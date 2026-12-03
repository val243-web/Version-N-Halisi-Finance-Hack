import { Router } from 'express';
import { z } from 'zod';
import {
  IdentityVerificationStatus,
  PaymentTransactionStatus,
} from '../../../shared/contracts/index.ts';
import { requireAuth, type AuthenticatedRequest } from '../../common/guards/auth.guard.ts';
import { AppError, ForbiddenError, NotFoundError, sendSuccess } from '../../common/errors.ts';
import { parseDto } from '../../common/validation.ts';
import { signWebhookHmac } from '../../common/security/crypto.ts';
import { env } from '../../config/env.ts';
import { getDb } from '../../db/database.ts';
import { processHalisiWebhook } from '../identity/identity.service.ts';
import {
  processPartnerDecisionWebhook,
  processPaymentConfirmationWebhook,
} from '../credits/credits.service.ts';

export const sandboxRouter = Router();

sandboxRouter.use(requireAuth);

function ensureSandboxAllowed(): void {
  if (env.nodeEnv === 'production') {
    throw new ForbiddenError(
      'Les outils de simulation sandbox sont désactivés en production.'
    );
  }
}

const sandboxIdentityDto = z.object({
  status: z.enum([IdentityVerificationStatus.VERIFIED, IdentityVerificationStatus.FAILED]),
});

sandboxRouter.post('/identity-callback', (req: AuthenticatedRequest, res, next) => {
  try {
    ensureSandboxAllowed();
    const dto = parseDto(sandboxIdentityDto, req.body);
    const db = getDb();
    const latest = db
      .prepare(
        `SELECT external_reference FROM identity_verifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`
      )
      .get(req.auth!.userId) as unknown as { external_reference: string } | undefined;

    if (!latest) {
      throw new NotFoundError("Aucune session Halisi en cours pour votre compte.");
    }

    const payload = {
      externalReference: latest.external_reference,
      status: dto.status,
      failureReason:
        dto.status === IdentityVerificationStatus.FAILED
          ? 'Test Sandbox : document illisible.'
          : undefined,
    };
    const raw = JSON.stringify(payload);
    const sig = signWebhookHmac(raw, env.halisi.webhookSecret);
    const result = processHalisiWebhook(raw, sig, payload);
    sendSuccess(res, { sandbox: true, ...result });
  } catch (err) {
    next(err);
  }
});

const sandboxPartnerDecisionDto = z.object({
  creditRequestId: z.string().uuid(),
  approved: z.boolean(),
  partnerName: z.string().trim().min(2).max(120),
  interestRatePercent: z.coerce.number().min(0).max(50),
  partnerFeesAmount: z.coerce.number().min(0),
});

sandboxRouter.post('/partner-decision', (req: AuthenticatedRequest, res, next) => {
  try {
    ensureSandboxAllowed();
    const dto = parseDto(sandboxPartnerDecisionDto, req.body);
    const db = getDb();
    const row = db
      .prepare(`SELECT id, user_id, requested_amount_cents, duration_months FROM credit_requests WHERE id = ?`)
      .get(dto.creditRequestId) as unknown as
      | { id: string; user_id: string; requested_amount_cents: number; duration_months: number }
      | undefined;

    if (!row) {
      throw new NotFoundError('Demande introuvable.');
    }
    if (row.user_id !== req.auth!.userId) {
      throw new ForbiddenError();
    }

    const payload = {
      creditRequestId: row.id,
      approved: dto.approved,
      partnerName: `${dto.partnerName} (Sandbox)`,
      principalAmount: Number((row.requested_amount_cents / 100).toFixed(2)),
      interestRatePercent: dto.interestRatePercent,
      partnerFeesAmount: dto.partnerFeesAmount,
      durationMonths: row.duration_months,
    };
    const raw = JSON.stringify(payload);
    const sig = signWebhookHmac(raw, env.payment.webhookSecret);
    const result = processPartnerDecisionWebhook(raw, sig, payload);
    sendSuccess(res, { sandbox: true, ...result });
  } catch (err) {
    next(err);
  }
});

const sandboxPaymentCallbackDto = z.object({
  transactionId: z.string().uuid(),
  status: z.enum([PaymentTransactionStatus.CONFIRMED, PaymentTransactionStatus.FAILED]),
});

sandboxRouter.post('/payment-callback', (req: AuthenticatedRequest, res, next) => {
  try {
    ensureSandboxAllowed();
    const dto = parseDto(sandboxPaymentCallbackDto, req.body);
    const db = getDb();
    const tx = db
      .prepare(`SELECT id, user_id FROM payment_transactions WHERE id = ?`)
      .get(dto.transactionId) as unknown as { id: string; user_id: string } | undefined;

    if (!tx) {
      throw new AppError('Transaction introuvable.', 404, 'NOT_FOUND');
    }
    if (tx.user_id !== req.auth!.userId) {
      throw new ForbiddenError();
    }

    const payload = {
      transactionId: tx.id,
      status: dto.status,
      partnerReference: `SBX-${tx.id.slice(0, 6).toUpperCase()}`,
    };
    const raw = JSON.stringify(payload);
    const sig = signWebhookHmac(raw, env.payment.webhookSecret);
    const result = processPaymentConfirmationWebhook(raw, sig, payload);
    sendSuccess(res, { sandbox: true, ...result });
  } catch (err) {
    next(err);
  }
});
