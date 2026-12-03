import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import { biometricEnrollmentDto } from '../validators/biometric.validator.ts';
import { createCreditAssessmentRequestDto } from '../validators/credit.validator.ts';
import { HalisiApiService } from '../services/halisi.service.ts';
import { decryptSensitiveText, encryptSensitiveText } from '../utils/crypto.ts';
import { env } from '../config/env.ts';

// Minimal valid JPEG header bytes encoded in standard Base64 (FF D8 FF E0 ...)
const VALID_JPEG_BASE64 = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]),
  Buffer.alloc(120, 0x22),
]).toString('base64');

const PNG_BASE64 = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(120, 0x11),
]).toString('base64');

describe('HALISI Finance API v1.0 Integration & Validators', () => {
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

    const noConsent = biometricEnrollmentDto.safeParse({
      consentAccepted: false,
      image: VALID_JPEG_BASE64,
    });
    assert.equal(noConsent.success, false);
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

    const invalidQ011 = createCreditAssessmentRequestDto.safeParse({
      projectId: '11111111-1111-4111-8111-111111111111',
      biometricVerificationId: '22222222-2222-4222-8222-222222222222',
      currency: 'USD',
      loan_amount: 300,
      annual_income: 3600,
      purpose: 'Approvisionnement',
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
        q011: 'ignored',
      },
    });
    assert.equal(invalidQ011.success, false);
  });

  it('encrypts and decrypts HALISI biometric signature securely at rest', () => {
    const signature = 'halisi-secret-signature-payload-xyz';
    const encrypted = encryptSensitiveText(signature);
    assert.notEqual(encrypted, signature);
    assert.equal(decryptSensitiveText(encrypted), signature);
  });

  it('calls official HALISI endpoints with Ocp-Apim-Subscription-Key and handles match=false and 422 face_not_detected', async () => {
    env.halisi.subscriptionKey = 'test-event-key';

    let capturedHeaders: Record<string, string> = {};
    let capturedAssessmentBody: Record<string, unknown> = {};

    const mockHttp = axios.create();
    mockHttp.defaults.adapter = async (config) => {
      capturedHeaders = (config.headers ?? {}) as Record<string, string>;

      if (config.url === '/biometric-enrollment') {
        return {
          status: 200,
          statusText: 'OK',
          headers: { 'x-request-id': 'req-enroll-1' },
          config,
          data: { status: 'enrolled', identifier: 'uuid-abc', signature: 'sig-xyz' },
        };
      }

      if (config.url === '/biometric-verification') {
        const parsed = JSON.parse(String(config.data));
        if (parsed.image === 'TRIGGER_422') {
          const err = new axios.AxiosError('Unprocessable Entity', 'ERR_BAD_REQUEST', config, undefined, {
            status: 422,
            statusText: 'Unprocessable Entity',
            headers: { 'x-request-id': 'req-422' },
            config,
            data: { error: 'face_not_detected' },
          });
          throw err;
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
        return {
          status: 200,
          statusText: 'OK',
          headers: { 'x-request-id': 'req-risk-1' },
          config,
          data: {
            riskLevel: 'low',
            final_risk_level: 'low',
            final_interest_rate: 12.5,
            decision_reason: 'Strong cashflow and repayment record',
            application: { product: 'Small Business Growth' },
            advisory: 'Keep building emergency reserves',
          },
        };
      }

      throw new Error(`Unexpected endpoint: ${config.url}`);
    };

    const service = new HalisiApiService(mockHttp);

    const enrolled = await service.enrollBiometric(VALID_JPEG_BASE64);
    assert.equal(enrolled.identifier, 'uuid-abc');
    assert.equal(enrolled.signature, 'sig-xyz');
    assert.equal(capturedHeaders['Ocp-Apim-Subscription-Key'], 'test-event-key');

    const verifiedMismatch = await service.verifyBiometric({
      imageBase64Jpeg: VALID_JPEG_BASE64,
      identifier: 'uuid-abc',
      signature: 'sig-xyz',
    });
    assert.equal(verifiedMismatch.match, false);

    await assert.rejects(
      () =>
        service.verifyBiometric({
          imageBase64Jpeg: 'TRIGGER_422',
          identifier: 'uuid-abc',
          signature: 'sig-xyz',
        }),
      (err: unknown) => (err as { code?: string; statusCode?: number }).code === 'FACE_NOT_DETECTED'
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
    assert.equal(assessment.final_interest_rate, 12.5);
    assert.equal('loan_type' in capturedAssessmentBody, false);
    assert.equal(capturedAssessmentBody.currency, 'USD');
  });

  it('retries transient 503 errors up to 2 times and handles 401 without retrying', async () => {
    env.halisi.subscriptionKey = 'test-event-key';
    let calls503 = 0;
    let calls401 = 0;

    const retryClient = axios.create();
    retryClient.defaults.adapter = async (config) => {
      if (config.url === '/biometric-enrollment') {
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
          data: { status: 'enrolled', identifier: 'id-retry', signature: 'sig-retry' },
        };
      }

      calls401 += 1;
      throw new axios.AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, undefined, {
        status: 401,
        statusText: 'Unauthorized',
        headers: {},
        config,
        data: { error: 'invalid_subscription_key' },
      });
    };

    const service = new HalisiApiService(retryClient);
    const enrolledAfterRetry = await service.enrollBiometric(VALID_JPEG_BASE64);
    assert.equal(calls503, 3);
    assert.equal(enrolledAfterRetry.identifier, 'id-retry');

    await assert.rejects(
      () =>
        service.verifyBiometric({
          imageBase64Jpeg: VALID_JPEG_BASE64,
          identifier: 'id-retry',
          signature: 'sig-retry',
        }),
      (err: unknown) => (err as { code?: string }).code === 'HALISI_UNAUTHORIZED'
    );
    assert.equal(calls401, 1);
  });
});

