import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../../common/guards/auth.guard.ts';
import { sendSuccess } from '../../common/errors.ts';
import {
  listUserNotifications,
  markNotificationAsRead,
} from './notifications.service.ts';

export const notificationsRouter = Router();

notificationsRouter.use(requireAuth);

notificationsRouter.get('/', (req: AuthenticatedRequest, res, next) => {
  try {
    const items = listUserNotifications(req.auth!.userId);
    sendSuccess(res, { notifications: items });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.patch('/:id/read', (req: AuthenticatedRequest, res, next) => {
  try {
    const notificationId = String(req.params.id);
    const updated = markNotificationAsRead(req.auth!.userId, notificationId);
    sendSuccess(res, { notification: updated });
  } catch (err) {
    next(err);
  }
});
