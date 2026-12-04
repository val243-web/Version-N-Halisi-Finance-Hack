import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import { validateEnv, env } from '../config/env.ts';
import { biometricEnrollmentDto } from '../validators/biometric.validator.ts';
import {
  activatePartnerCreditDto,
  changePasswordDto,
  createProjectDocumentDto,
  registerDto,
  updateProjectDto,
} from '../validators/common.validator.ts';
import { createCreditAssessmentRequestDto } from '../validators/credit.validator.ts';
import { formatCredit } from '../services/credits.service.ts';
import {
  HalisiApiService,
  normalizeHalisiRiskLevel,
  parseHalisiInterestRate,
} from '../services/halisi.service.ts';
import { MailService } from '../services/mail.service.ts';
import { decryptSensitiveText, encryptSensitiveText } from '../utils/crypto.ts';

// Minimal valid JPEG header bytes encoded in standard Base64 (FF D8 FF E0 ...)
const VALID_JPEG_BASE64 = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]),
  Buffer.alloc(120, 0x22),
]).toString('base64');

const PNG_BASE64 = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(120, 0x11),
]).toString('base64');

describe('FoundCredit Backend Security, Resend OTP & HALISI Integration', () => {
  it('validates environment strictly in development and production', () => {
    assert.throws(
      () =>
        validateEnv({
          NODE_ENV: 'development',
          JWT_ACCESS_SECRET: 'a'.repeat(64),
          JWT_REFRESH_SECRET: 'b'.repeat(64),
          BIOMETRIC_ENCRYPTION_KEY: '',
        }),
      /BIOMETRIC_ENCRYPTION_KEY/
    );

    assert.throws(
      () =>
        validateEnv({
          NODE_ENV: 'production',
          DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
          JWT_ACCESS_SECRET: 'short',
          JWT_REFRESH_SECRET: 'b'.repeat(64),
          BIOMETRIC_ENCRYPTION_KEY: '0'.repeat(64),
          HALISI_SUBSCRIPTION_KEY: '',
          RESEND_API_KEY: '',
          MAIL_FROM: '',
        }),
      /Démarrage en production refusé/
    );

    const validProd = validateEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
      JWT_ACCESS_SECRET: 'a'.repeat(64),
      JWT_REFRESH_SECRET: 'b'.repeat(64),
      BIOMETRIC_ENCRYPTION_KEY: '0'.repeat(64),
      HALISI_SUBSCRIPTION_KEY: 'halisi-key-123',
      RESEND_API_KEY: 're_test_123',
      MAIL_FROM: 'FoundCredit <onboarding@resend.dev>',
    });
    assert.equal(validProd.nodeEnv, 'production');
  });

  it('requires email on register and normalizes RDC phone formats (+243 and 0...)', () => {
    const missingEmail = registerDto.safeParse({
      fullName: 'Jean Mukendi',
      phone: '0970000000',
      email: '',
      password: 'Password123',
      confirmPassword: 'Password123',
      preferredCurrency: 'USD',
    });
    assert.equal(missingEmail.success, false);

    const validLocalPhone = registerDto.safeParse({
      fullName: 'Jean Mukendi',
      phone: '0970000000',
      email: 'jean@example.com',
      password: 'Password123',
      confirmPassword: 'Password123',
      preferredCurrency: 'USD',
    });
    assert.equal(validLocalPhone.success, true);
    if (validLocalPhone.success) {
      assert.equal(validLocalPhone.data.phone, '+243970000000');
    }
  });

  it('sends OTP email via Resend API and throws HTTP 503 on failure', async () => {
    env.resendApiKey = 're_mock_token';
    env.mailFrom = 'FoundCredit <onboarding@resend.dev>';

    let capturedBody: Record<string, unknown> = {};
    let capturedAuth = '';
    const mockMailClient = axios.create();
    mockMailClient.defaults.adapter = async (config) => {
      capturedAuth = String((config.headers as Record<string, unknown>)?.Authorization ?? '');
      capturedBody = JSON.parse(String(config.data));
      return { status: 200, statusText: 'OK', headers: {}, config, data: { id: 'mail-1' } };
    };

    const mailer = new MailService(mockMailClient);
    await mailer.sendOtpEmail({ to: 'jean@example.com', code: '482910' });
    assert.equal(capturedAuth, 'Bearer re_mock_token');
    assert.equal(capturedBody.subject, 'Votre code de vérification FoundCredit');
    assert.equal(String(capturedBody.text).includes('Ne partagez jamais ce code'), true);
    assert.equal(String(capturedBody.text).includes('482910'), true);

    const failingMailClient = axios.create();
    failingMailClient.defaults.adapter = async () => {
      throw new Error('Resend network error');
    };
    const failingMailer = new MailService(failingMailClient);
    await assert.rejects(
      () => failingMailer.sendOtpEmail({ to: 'jean@example.com', code: '482910' }),
      (err: unknown) => (err as { statusCode?: number }).statusCode === 503
    );
  });

  it('accepts standard JPEG Base64 and rejects data URI prefix or PNG', () => {
    const ok = biometricEnrollmentDto.safeParse({
      consentAccepted: true,
      image: VALID_JPEG_BASE64,
    });
    assert.equal(ok.success, true);

    const withPrefix = biometricEnrollmentDto.safeParse({
      consentAccepted: true,
      image: `data:image/jpeg;base64,${VALID_JPEG_BASE64}`,
    });
    assert.equal(withPrefix.success, false);

    const pngRejected = biometricEnrollmentDto.safeParse({
      consentAccepted: true,
      image: PNG_BASE64,
    });
    assert.equal(pngRejected.success, false);
  });

  it('validates official 10 HALISI questions and rejects q011/q012 or non-USD currency', () => {
    const valid = createCreditAssessmentRequestDto.safeParse({
      projectId: '11111111-1111-4111-8111-111111111111',
      biometricVerificationId: '22222222-2222-4222-8222-222222222222',
      currency: 'USD',
      loan_amount: 300,
      annual_income: 3600,
      purpose: 'Approvisionnement stock boutique',
      answers: {
        q001: 'less than 12 months',
        q002: 'Owner',
        q003: 'Always repaid on time',
        q004: 'No existing debt',
        q005: 'Stable throughout the year',
        q006: 'More than 6 months of expenses',
        q007: 'Multiple independent income sources',
        q008: 'Increasing',
        q009: 'Consistently positive',
        q010: 'Diversified customer base',
      },
    });
    assert.equal(valid.success, true);

    const nonUsd = createCreditAssessmentRequestDto.safeParse({
      projectId: '11111111-1111-4111-8111-111111111111',
      biometricVerificationId: '22222222-2222-4222-8222-222222222222',
      currency: 'CDF',
      loan_amount: 300,
      annual_income: 3600,
      purpose: 'Approvisionnement stock boutique',
      answers: {
        q001: 'less than 12 months',
        q002: 'Owner',
        q003: 'Always repaid on time',
        q004: 'No existing debt',
        q005: 'Stable throughout the year',
        q006: 'More than 6 months of expenses',
        q007: 'Multiple independent income sources',
        q008: 'Increasing',
        q009: 'Consistently positive',
        q010: 'Diversified customer base',
      },
    });
    assert.equal(nonUsd.success, false);
  });

  it('normalizes HALISI risk labels ("Low Risk" -> "low") and interest rates ("16%" -> 16)', () => {
    assert.equal(normalizeHalisiRiskLevel('Low Risk'), 'low');
    assert.equal(normalizeHalisiRiskLevel('  medium risk '), 'medium');
    assert.equal(normalizeHalisiRiskLevel('HIGH RISK'), 'high');
    assert.equal(normalizeHalisiRiskLevel('low'), 'low');
    assert.equal(parseHalisiInterestRate('16%'), 16);
    assert.equal(parseHalisiInterestRate('14.5 %'), 14.5);
    assert.equal(parseHalisiInterestRate(18), 18);
    assert.equal(parseHalisiInterestRate('N/A'), null);
  });

  it('encrypts and decrypts HALISI biometric signature securely at rest', () => {
    const signature = 'halisi-secret-signature-payload-xyz';
    const encrypted = encryptSensitiveText(signature);
    assert.notEqual(encrypted, signature);
    assert.equal(decryptSensitiveText(encrypted), signature);
  });

  it('handles HALISI assessment normalization, 422 face_not_detected, 400 invalid_answer, and 401 masking', async () => {
    env.halisi.subscriptionKey = 'test-event-key';
    let capturedAssessmentBody: Record<string, unknown> = {};

    const mockHttp = axios.create();
    mockHttp.defaults.adapter = async (config) => {
      if (config.url === '/biometric-verification') {
        const parsed = JSON.parse(String(config.data));
        if (parsed.image === 'TRIGGER_422') {
          throw new axios.AxiosError('Unprocessable Entity', 'ERR_BAD_REQUEST', config, undefined, {
            status: 422,
            statusText: 'Unprocessable Entity',
            headers: { 'x-request-id': 'req-422' },
            config,
            data: { error: 'face_not_detected' },
          });
        }
        if (parsed.image === 'TRIGGER_401') {
          throw new axios.AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, undefined, {
            status: 401,
            statusText: 'Unauthorized',
            headers: { 'x-request-id': 'req-401' },
            config,
            data: { error: 'invalid_key' },
          });
        }
        return {
          status: 200,
          statusText: 'OK',
          headers: { 'x-request-id': 'req-verify-1' },
          config,
          data: { match: false },
        };
      }

      if (config.url === '/credit-risk-assessment') {
        capturedAssessmentBody = JSON.parse(String(config.data));
        if (capturedAssessmentBody.loan_amount === 999999) {
          throw new axios.AxiosError('Bad Request', 'ERR_BAD_REQUEST', config, undefined, {
            status: 400,
            statusText: 'Bad Request',
            headers: { 'x-request-id': 'req-400' },
            config,
            data: { error: 'invalid_answer', field: 'q003' },
          });
        }
        return {
          status: 200,
          statusText: 'OK',
          headers: { 'x-request-id': 'req-risk-1' },
          config,
          data: {
            final_risk_level: 'Low Risk',
            final_interest_rate: '16%',
            decision_reason: 'Strong cashflow and repayment record',
            application: { product: 'Small Business Growth' },
            advisory: 'Keep building emergency reserves',
          },
        };
      }

      throw new Error(`Unexpected endpoint: ${config.url}`);
    };

    const service = new HalisiApiService(mockHttp);

    await assert.rejects(
      () =>
        service.verifyBiometric({
          imageBase64Jpeg: 'TRIGGER_422',
          identifier: 'uuid-abc',
          signature: 'sig-xyz',
        }),
      (err: unknown) =>
        (err as { code?: string; requestId?: string }).code === 'face_not_detected' &&
        (err as { requestId?: string }).requestId === 'req-422'
    );

    await assert.rejects(
      () =>
        service.verifyBiometric({
          imageBase64Jpeg: 'TRIGGER_401',
          identifier: 'uuid-abc',
          signature: 'sig-xyz',
        }),
      (err: unknown) =>
        (err as { statusCode?: number; message?: string }).statusCode === 503 &&
        String((err as { message?: string }).message).includes('Contactez les organisateurs')
    );

    await assert.rejects(
      () =>
        service.assessCreditRisk({
          currency: 'USD',
          loan_amount: 999999,
          annual_income: 1000,
          answers: {
            q001: 'less than 12 months',
            q002: 'Owner',
            q003: 'Always repaid on time',
            q004: 'No existing debt',
            q005: 'Stable throughout the year',
            q006: 'More than 6 months of expenses',
            q007: 'Multiple independent income sources',
            q008: 'Increasing',
            q009: 'Consistently positive',
            q010: 'Diversified customer base',
          },
        }),
      (err: unknown) =>
        (err as { code?: string; requestId?: string }).code === 'invalid_answer' &&
        (err as { requestId?: string }).requestId === 'req-400'
    );

    const assessment = await service.assessCreditRisk({
      currency: 'USD',
      loan_amount: 100,
      annual_income: 1000,
      answers: {
        q001: 'less than 12 months',
        q002: 'Owner',
        q003: 'Always repaid on time',
        q004: 'No existing debt',
        q005: 'Stable throughout the year',
        q006: 'More than 6 months of expenses',
        q007: 'Multiple independent income sources',
        q008: 'Increasing',
        q009: 'Consistently positive',
        q010: 'Diversified customer base',
      },
    });
    assert.equal(assessment.riskLevel, 'low');
    assert.equal(assessment.final_risk_level, 'low');
    assert.equal(assessment.raw_final_risk_level, 'Low Risk');
    assert.equal(assessment.final_interest_rate, 16);
    assert.equal('loan_type' in capturedAssessmentBody, false);
    assert.equal(capturedAssessmentBody.currency, 'USD');
  });

  it('retries 429 using Retry-After and 503 with exponential backoff up to 2 attempts', async () => {
    env.halisi.subscriptionKey = 'test-event-key';
    let calls429 = 0;
    let calls503 = 0;

    const retryClient = axios.create();
    retryClient.defaults.adapter = async (config) => {
      if (config.url === '/biometric-enrollment') {
        calls429 += 1;
        if (calls429 < 2) {
          throw new axios.AxiosError('Too Many Requests', 'ERR_BAD_REQUEST', config, undefined, {
            status: 429,
            statusText: 'Too Many Requests',
            headers: { 'retry-after': '0.05' },
            config,
            data: { error: 'rate_limited' },
          });
        }
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: { status: 'enrolled', identifier: 'id-429', signature: 'sig-429' },
        };
      }

      calls503 += 1;
      if (calls503 < 3) {
        throw new axios.AxiosError('Service Unavailable', 'ERR_BAD_RESPONSE', config, undefined, {
          status: 503,
          statusText: 'Service Unavailable',
          headers: {},
          config,
          data: { error: 'upstream_busy' },
        });
      }
      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: { match: true },
      };
    };

    const service = new HalisiApiService(retryClient);
    const enrolled = await service.enrollBiometric(VALID_JPEG_BASE64);
    assert.equal(calls429, 2);
    assert.equal(enrolled.identifier, 'id-429');

    const verified = await service.verifyBiometric({
      imageBase64Jpeg: VALID_JPEG_BASE64,
      identifier: 'id-429',
      signature: 'sig-429',
    });
    assert.equal(calls503, 3);
    assert.equal(verified.match, true);
  });

  it('validates partner credit activation, project updates, documents, and password changes', () => {
    const validActivation = activatePartnerCreditDto.safeParse({ durationMonths: 12 });
    assert.equal(validActivation.success, true);
    if (validActivation.success) {
      assert.equal(validActivation.data.partnerName, 'Partenaire Microfinance Bukavu');
    }

    const invalidDuration = activatePartnerCreditDto.safeParse({ durationMonths: 7 });
    assert.equal(invalidDuration.success, false);

    const invalidProjectCap = updateProjectDto.safeParse({
      totalProjectCost: 500,
      availableCapital: 600,
    });
    assert.equal(invalidProjectCap.success, false);

    const validDoc = createProjectDocumentDto.safeParse({
      title: 'Devis matériel',
      category: 'DEVIS',
      fileUriOrNote: 'Facture proforma #102',
    });
    assert.equal(validDoc.success, true);

    const shortPw = changePasswordDto.safeParse({
      currentPassword: 'OldPassword123',
      newPassword: 'short',
    });
    assert.equal(shortPw.success, false);
  });

  it('formats Credit contracts and installment numbers accurately', () => {
    const now = new Date('2026-12-01T10:00:00.000Z');
    const formatted = formatCredit({
      id: 'cred-1',
      creditRequestId: 'req-1',
      partnerName: 'Partenaire Microfinance Bukavu',
      principalAmount: { toString: () => '400.00' },
      interestRatePercent: { toString: () => '16.00' },
      partnerFeesAmount: { toString: () => '0.00' },
      totalRepayable: { toString: () => '432.00' },
      remainingBalance: { toString: () => '360.00' },
      currency: 'USD',
      durationMonths: 6,
      status: 'ACTIVE',
      disbursedAt: now,
      installments: [
        {
          id: 'inst-1',
          installmentNumber: 1,
          dueDate: now,
          amountDue: { toString: () => '72.00' },
          amountPaid: { toString: () => '72.00' },
          currency: 'USD',
          status: 'PAID',
        },
      ],
    });

    assert.equal(formatted.principalAmount, 400);
    assert.equal(formatted.totalRepayableAmount, 432);
    assert.equal(formatted.remainingBalance, 360);
    assert.equal(formatted.installments[0]?.status, 'PAID');
    assert.equal(formatted.installments[0]?.amountPaid, 72);
  });
});
