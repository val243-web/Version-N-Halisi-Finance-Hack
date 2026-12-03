import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';

process.env.FOUNDCREDIT_DB_PATH = ':memory:';
process.env.NODE_ENV = 'test';

import { createApiApp } from '../app.ts';
import { resetDbForTests } from '../db/database.ts';
import { signWebhookHmac } from '../common/security/crypto.ts';
import { env } from '../config/env.ts';

let server: http.Server;
let baseUrl = '';

async function requestJson<T>(
  path: string,
  options: RequestInit = {}
): Promise<{ status: number; body: { success: boolean; data?: T; error?: { code: string; message: string } } }> {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const body = await res.json();
  return { status: res.status, body };
}

before(async () => {
  const app = createApiApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  resetDbForTests();
});

describe('FoundCredit End-to-End API', () => {
  let accessToken = '';
  let refreshToken = '';
  let userId = '';
  let otherToken = '';
  let projectId = '';
  let creditRequestId = '';
  let creditId = '';
  let firstInstallmentId = '';

  it('returns API health', async () => {
    const res = await requestJson<{ status: string }>('/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data?.status, 'ok');
  });

  it('registers user, verifies OTP, and enforces refresh token rotation', async () => {
    const reg = await requestJson<{
      user: { id: string; phoneVerified: boolean };
      accessToken: string;
      refreshToken: string;
      devOtpPreview?: string;
    }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Jean Mukendi',
        phone: '+243990111222',
        email: 'jean.mukendi@exemple.com',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        preferredCurrency: 'USD',
      }),
    });

    assert.equal(reg.status, 201);
    assert.ok(reg.body.data?.accessToken);
    assert.ok(reg.body.data?.devOtpPreview);
    accessToken = reg.body.data!.accessToken;
    refreshToken = reg.body.data!.refreshToken;
    userId = reg.body.data!.user.id;

    const otpRes = await requestJson<{ verified: boolean; user: { phoneVerified: boolean } }>(
      '/auth/verify-otp',
      {
        method: 'POST',
        body: JSON.stringify({
          phone: '+243990111222',
          code: reg.body.data!.devOtpPreview,
          purpose: 'REGISTER',
        }),
      }
    );

    assert.equal(otpRes.status, 200);
    assert.equal(otpRes.body.data?.verified, true);
    assert.equal(otpRes.body.data?.user.phoneVerified, true);

    // Refresh token rotation
    const rotated = await requestJson<{ accessToken: string; refreshToken: string }>(
      '/auth/refresh',
      {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      }
    );
    assert.equal(rotated.status, 200);
    assert.notEqual(rotated.body.data?.refreshToken, refreshToken);
    accessToken = rotated.body.data!.accessToken;
    refreshToken = rotated.body.data!.refreshToken;
  });

  it('handles Halisi verification and rejects unsigned webhooks', async () => {
    const init = await requestJson<{
      verification: { externalReference: string; status: string; providerConfigured: boolean };
    }>('/identity/verify', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ selfieProvided: true, documentType: 'NATIONAL_ID' }),
    });

    assert.equal(init.status, 201);
    assert.equal(init.body.data?.verification.status, 'PENDING');
    assert.equal(init.body.data?.verification.providerConfigured, false);

    const payload = {
      externalReference: init.body.data!.verification.externalReference,
      status: 'VERIFIED',
    };

    // Unsigned webhook must fail
    const unsigned = await requestJson('/identity/webhook', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    assert.equal(unsigned.status, 401);

    // Signed webhook must succeed
    const sig = signWebhookHmac(JSON.stringify(payload), env.halisi.webhookSecret);
    const signed = await requestJson<{ updated: boolean; status: string }>('/identity/webhook', {
      method: 'POST',
      headers: { 'X-Halisi-Signature': sig },
      body: JSON.stringify(payload),
    });
    assert.equal(signed.status, 200);
    assert.equal(signed.body.data?.status, 'VERIFIED');
  });

  it('creates project with server-computed financing gap and enforces ownership', async () => {
    const created = await requestJson<{
      project: { id: string; financials: { requestedFinancing: number } };
    }>('/projects', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        name: 'Boutique de vêtements à Bukavu',
        pathway: 'WITH_EXISTING_CAPITAL',
        sector: 'COMMERCE',
        description: 'Ouverture et approvisionnement initial d’une boutique de vêtements.',
        location: 'Bukavu',
        targetAudience: 'Jeunes actifs et familles',
        currency: 'USD',
        totalProjectCost: 500,
        availableCapital: 200,
        projectedMonthlyRevenue: 450,
        projectedMonthlyExpenses: 220,
      }),
    });

    assert.equal(created.status, 201);
    assert.equal(created.body.data?.project.financials.requestedFinancing, 300);
    projectId = created.body.data!.project.id;

    // Register second user and confirm ownership check blocks access
    const otherReg = await requestJson<{ accessToken: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Autre Utilisateur',
        phone: '+243990333444',
        password: 'Password123!',
        confirmPassword: 'Password123!',
      }),
    });
    otherToken = otherReg.body.data!.accessToken;

    const forbidden = await requestJson(`/projects/${projectId}`, {
      headers: { Authorization: `Bearer ${otherToken}` },
    });
    assert.equal(forbidden.status, 403);
  });

  it('submits credit request, evaluates project, processes partner credit & idempotent payment', async () => {
    // Reject amount exceeding project financing need
    const tooMuch = await requestJson('/credit-requests', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        projectId,
        requestedAmount: 900,
        durationMonths: 6,
        purpose: 'Démarrage d’activité commerciale',
      }),
    });
    assert.equal(tooMuch.status, 400);

    const cr = await requestJson<{ creditRequest: { id: string } }>('/credit-requests', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        projectId,
        requestedAmount: 300,
        durationMonths: 6,
        purpose: 'Démarrage d’activité commerciale',
      }),
    });
    assert.equal(cr.status, 201);
    creditRequestId = cr.body.data!.creditRequest.id;

    const sub = await requestJson<{ creditRequest: { status: string } }>(
      `/credit-requests/${creditRequestId}/submit`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    assert.equal(sub.status, 200);
    assert.equal(sub.body.data?.creditRequest.status, 'SUBMITTED');

    const evalRes = await requestJson<{
      evaluation: {
        completenessScore: number;
        estimatedMonthlyNetCashflow: number;
        decisionNotice: string;
      };
    }>(`/credit-requests/${creditRequestId}/evaluate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    assert.equal(evalRes.status, 201);
    assert.equal(evalRes.body.data?.evaluation.estimatedMonthlyNetCashflow, 230);
    assert.ok(evalRes.body.data?.evaluation.decisionNotice.includes('organisme financier'));

    // Signed partner decision creates credit & 6 installments
    const decisionPayload = {
      creditRequestId,
      approved: true,
      partnerName: 'Partenaire Microfinance RDC',
      principalAmount: 300,
      interestRatePercent: 0,
      partnerFeesAmount: 0,
      durationMonths: 6,
    };
    const decisionSig = signWebhookHmac(
      JSON.stringify(decisionPayload),
      env.payment.webhookSecret
    );
    const decisionRes = await requestJson<{ approved: boolean; creditId: string }>(
      '/credits/webhook/partner-decision',
      {
        method: 'POST',
        headers: { 'X-Partner-Signature': decisionSig },
        body: JSON.stringify(decisionPayload),
      }
    );
    assert.equal(decisionRes.status, 200);
    assert.equal(decisionRes.body.data?.approved, true);
    creditId = decisionRes.body.data!.creditId;

    const repRes = await requestJson<{
      installments: Array<{ id: string; amountDue: number; status: string }>;
    }>(`/credits/${creditId}/repayments`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    assert.equal(repRes.status, 200);
    assert.equal(repRes.body.data?.installments.length, 6);
    firstInstallmentId = repRes.body.data!.installments[0].id;
    assert.equal(repRes.body.data!.installments[0].amountDue, 50);

    // Idempotent payment initiation
    const idemKey = crypto.randomUUID();
    const pay1 = await requestJson<{ transaction: { id: string; status: string } }>(
      `/credits/${creditId}/repayments/${firstInstallmentId}/pay`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Idempotency-Key': idemKey,
        },
        body: JSON.stringify({}),
      }
    );
    assert.equal(pay1.status, 201);
    assert.equal(pay1.body.data?.transaction.status, 'PENDING_CONFIRMATION');

    const pay2 = await requestJson<{ transaction: { id: string } }>(
      `/credits/${creditId}/repayments/${firstInstallmentId}/pay`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Idempotency-Key': idemKey,
        },
        body: JSON.stringify({}),
      }
    );
    assert.equal(pay2.body.data?.transaction.id, pay1.body.data?.transaction.id);

    // Signed payment webhook marks installment PAID and reduces remaining balance
    const payWebhookPayload = {
      transactionId: pay1.body.data!.transaction.id,
      status: 'CONFIRMED',
      partnerReference: 'PARTNER-TX-001',
    };
    const paySig = signWebhookHmac(
      JSON.stringify(payWebhookPayload),
      env.payment.webhookSecret
    );
    const payConfirm = await requestJson<{ updated: boolean; status: string }>(
      '/credits/webhook/payment',
      {
        method: 'POST',
        headers: { 'X-Partner-Signature': paySig },
        body: JSON.stringify(payWebhookPayload),
      }
    );
    assert.equal(payConfirm.status, 200);
    assert.equal(payConfirm.body.data?.status, 'CONFIRMED');

    const repAfter = await requestJson<{
      credit: { remainingBalance: number };
      installments: Array<{ status: string }>;
    }>(`/credits/${creditId}/repayments`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    assert.equal(repAfter.body.data?.credit.remainingBalance, 250);
    assert.equal(repAfter.body.data?.installments[0].status, 'PAID');
    assert.equal(repAfter.body.data?.installments[1].status, 'DUE');
    assert.ok(userId);
  });
});
