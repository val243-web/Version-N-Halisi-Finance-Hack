import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../../common/guards/auth.guard.ts';
import { sendSuccess } from '../../common/errors.ts';
import { parseDto } from '../../common/validation.ts';
import { halisiWebhookDto, startIdentityVerificationDto } from './identity.dto.ts';
import {
  getIdentityVerificationStatus,
  initiateIdentityVerification,
  processHalisiWebhook,
} from './identity.service.ts';

export const identityRouter = Router();

identityRouter.post('/verify', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const dto = parseDto(startIdentityVerificationDto, req.body);
    const result = await initiateIdentityVerification(req.auth!.userId, dto, req.ip);
    sendSuccess(res, result, 201);
  } catch (err) {
    next(err);
  }
});

identityRouter.get('/status', requireAuth, (req: AuthenticatedRequest, res, next) => {
  try {
    const status = getIdentityVerificationStatus(req.auth!.userId);
    sendSuccess(res, status);
  } catch (err) {
    next(err);
  }
});

identityRouter.post('/webhook', (req, res, next) => {
  try {
    const signature = String(req.headers['x-halisi-signature'] || '');
    const rawBody =
      (req as typeof req & { rawBody?: string }).rawBody ??
      JSON.stringify(req.body ?? {});
    const dto = parseDto(halisiWebhookDto, req.body);
    const result = processHalisiWebhook(rawBody, signature, dto);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});
