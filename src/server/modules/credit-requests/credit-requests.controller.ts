import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../../common/guards/auth.guard.ts';
import { sendSuccess } from '../../common/errors.ts';
import { parseDto } from '../../common/validation.ts';
import { createCreditRequestDto } from './credit-requests.dto.ts';
import {
  createCreditRequest,
  getCreditRequestById,
  listCreditRequests,
  submitCreditRequest,
} from './credit-requests.service.ts';

export const creditRequestsRouter = Router();

creditRequestsRouter.use(requireAuth);

creditRequestsRouter.post('/', (req: AuthenticatedRequest, res, next) => {
  try {
    const dto = parseDto(createCreditRequestDto, req.body);
    const request = createCreditRequest(req.auth!.userId, dto, req.ip);
    sendSuccess(res, { creditRequest: request }, 201);
  } catch (err) {
    next(err);
  }
});

creditRequestsRouter.get('/', (req: AuthenticatedRequest, res, next) => {
  try {
    const requests = listCreditRequests(req.auth!.userId);
    sendSuccess(res, { creditRequests: requests });
  } catch (err) {
    next(err);
  }
});

creditRequestsRouter.get('/:id', (req: AuthenticatedRequest, res, next) => {
  try {
    const request = getCreditRequestById(req.auth!.userId, String(req.params.id));
    sendSuccess(res, { creditRequest: request });
  } catch (err) {
    next(err);
  }
});

creditRequestsRouter.post('/:id/submit', (req: AuthenticatedRequest, res, next) => {
  try {
    const request = submitCreditRequest(req.auth!.userId, String(req.params.id), req.ip);
    sendSuccess(res, { creditRequest: request });
  } catch (err) {
    next(err);
  }
});
