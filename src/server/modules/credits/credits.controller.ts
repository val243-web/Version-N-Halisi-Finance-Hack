import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../../common/guards/auth.guard.ts';
import { sendSuccess } from '../../common/errors.ts';
import { parseDto } from '../../common/validation.ts';
import {
  initiateRepaymentDto,
  partnerDecisionWebhookDto,
  paymentWebhookDto,
} from './credits.dto.ts';
import {
  getCreditById,
  getCreditRepayments,
  initiateInstallmentPayment,
  listUserCredits,
  processPartnerDecisionWebhook,
  processPaymentConfirmationWebhook,
} from './credits.service.ts';

export const creditsRouter = Router();

creditsRouter.get('/', requireAuth, (req: AuthenticatedRequest, res, next) => {
  try {
    const credits = listUserCredits(req.auth!.userId);
    sendSuccess(res, { credits });
  } catch (err) {
    next(err);
  }
});

creditsRouter.get('/:id', requireAuth, (req: AuthenticatedRequest, res, next) => {
  try {
    const credit = getCreditById(req.auth!.userId, String(req.params.id));
    sendSuccess(res, { credit });
  } catch (err) {
    next(err);
  }
});

creditsRouter.get('/:id/repayments', requireAuth, (req: AuthenticatedRequest, res, next) => {
  try {
    const data = getCreditRepayments(req.auth!.userId, String(req.params.id));
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

creditsRouter.post(
  '/:id/repayments/:installmentId/pay',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const dto = parseDto(initiateRepaymentDto, req.body ?? {});
      const idempotencyKey = String(req.headers['idempotency-key'] || '');
      const result = await initiateInstallmentPayment({
        userId: req.auth!.userId,
        creditId: String(req.params.id),
        installmentId: String(req.params.installmentId),
        idempotencyKey,
        requestedAmount: dto.amount,
        ipAddress: req.ip,
      });
      sendSuccess(res, result, 201);
    } catch (err) {
      next(err);
    }
  }
);

creditsRouter.post('/webhook/partner-decision', (req, res, next) => {
  try {
    const signature = String(req.headers['x-partner-signature'] || '');
    const rawBody =
      (req as typeof req & { rawBody?: string }).rawBody ??
      JSON.stringify(req.body ?? {});
    const dto = parseDto(partnerDecisionWebhookDto, req.body);
    const result = processPartnerDecisionWebhook(rawBody, signature, dto);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

creditsRouter.post('/webhook/payment', (req, res, next) => {
  try {
    const signature = String(req.headers['x-partner-signature'] || '');
    const rawBody =
      (req as typeof req & { rawBody?: string }).rawBody ??
      JSON.stringify(req.body ?? {});
    const dto = parseDto(paymentWebhookDto, req.body);
    const result = processPaymentConfirmationWebhook(rawBody, signature, dto);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});
