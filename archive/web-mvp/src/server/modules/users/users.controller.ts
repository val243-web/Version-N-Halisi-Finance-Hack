import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../../common/guards/auth.guard.ts';
import { sendSuccess } from '../../common/errors.ts';
import { parseDto } from '../../common/validation.ts';
import { updateProfileDto } from './users.dto.ts';
import { getUserProfile, updateUserProfile } from './users.service.ts';

export const usersRouter = Router();

usersRouter.use(requireAuth);

usersRouter.get('/me', (req: AuthenticatedRequest, res, next) => {
  try {
    const profile = getUserProfile(req.auth!.userId);
    sendSuccess(res, { user: profile });
  } catch (err) {
    next(err);
  }
});

usersRouter.patch('/me', (req: AuthenticatedRequest, res, next) => {
  try {
    const dto = parseDto(updateProfileDto, req.body);
    const profile = updateUserProfile(req.auth!.userId, dto, req.ip);
    sendSuccess(res, { user: profile });
  } catch (err) {
    next(err);
  }
});
