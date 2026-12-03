import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../../common/guards/auth.guard.ts';
import { sendSuccess } from '../../common/errors.ts';
import {
  evaluateCreditRequest,
  listEvaluationsForRequest,
} from './evaluation.service.ts';

export const evaluationRouter = Router();

evaluationRouter.use(requireAuth);

evaluationRouter.post('/:id/evaluate', (req: AuthenticatedRequest, res, next) => {
  try {
    const report = evaluateCreditRequest(req.auth!.userId, String(req.params.id), req.ip);
    sendSuccess(res, { evaluation: report }, 201);
  } catch (err) {
    next(err);
  }
});

evaluationRouter.get('/:id/evaluations', (req: AuthenticatedRequest, res, next) => {
  try {
    const evaluations = listEvaluationsForRequest(req.auth!.userId, String(req.params.id));
    sendSuccess(res, { evaluations });
  } catch (err) {
    next(err);
  }
});
