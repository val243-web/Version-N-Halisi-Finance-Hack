import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth, requireVerifiedAccount } from '../middlewares/auth.middleware.ts';
import { sendSuccess } from '../utils/errors.ts';
import {
  authController,
  biometricController,
  creditAssessmentController,
  creditsController,
  dashboardController,
  notificationsController,
  projectsController,
  usersController,
} from '../controllers/api.controller.ts';

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});

export const v1Router = Router();

v1Router.get('/health', (_req, res) => {
  sendSuccess(res, { status: 'ok', service: 'FoundCredit Mobile API v1' });
});

// Auth
v1Router.post('/auth/register', authLimiter, authController.register);
v1Router.post('/auth/login', authLimiter, authController.login);
v1Router.post('/auth/verify-otp', authLimiter, authController.verifyOtp);
v1Router.post('/auth/resend-otp', authLimiter, authController.resendOtp);
v1Router.post('/auth/refresh', authController.refresh);
v1Router.post('/auth/logout', authController.logout);
v1Router.post('/auth/recover/request', authLimiter, authController.requestRecovery);
v1Router.post('/auth/recover/reset', authLimiter, authController.resetPassword);
v1Router.post('/auth/change-password', requireAuth, authController.changePassword);

// Users
v1Router.get('/users/me', requireAuth, usersController.me);
v1Router.patch('/users/me', requireAuth, usersController.updateMe);

// Biometric HALISI gateway (server-side subscription key only)
v1Router.get('/biometric/status', requireAuth, biometricController.status);
v1Router.post('/biometric/enroll', requireAuth, requireVerifiedAccount, biometricController.enroll);
v1Router.post('/biometric/verify', requireAuth, requireVerifiedAccount, biometricController.verify);
v1Router.delete('/biometric', requireAuth, biometricController.remove);

// Projects
v1Router.get('/projects', requireAuth, projectsController.list);
v1Router.post('/projects', requireAuth, requireVerifiedAccount, projectsController.create);
v1Router.get('/projects/:id', requireAuth, projectsController.detail);
v1Router.patch('/projects/:id', requireAuth, requireVerifiedAccount, projectsController.update);
v1Router.post('/projects/:id/documents', requireAuth, requireVerifiedAccount, projectsController.addDocument);
v1Router.delete('/projects/:id/documents/:docId', requireAuth, requireVerifiedAccount, projectsController.removeDocument);
v1Router.post('/projects/:id/archive', requireAuth, projectsController.archive);
v1Router.post('/projects/:id/assistant', requireAuth, projectsController.assistant);

// Credit Requests & HALISI Risk Assessment
v1Router.get('/credit-requests', requireAuth, creditAssessmentController.list);
v1Router.get('/credit-requests/:id', requireAuth, creditAssessmentController.detail);
v1Router.post('/credit-requests/assess', requireAuth, requireVerifiedAccount, creditAssessmentController.assess);
v1Router.post(
  '/credit-requests/:id/activate-partner-credit',
  requireAuth,
  requireVerifiedAccount,
  creditAssessmentController.activatePartnerCredit
);

// Dashboard, Credits & Notifications
v1Router.get('/dashboard', requireAuth, dashboardController.summary);
v1Router.get('/credits', requireAuth, creditsController.list);
v1Router.get('/credits/:id/repayments', requireAuth, creditsController.repayments);
v1Router.post(
  '/credits/:id/repayments/:installmentId/pay',
  requireAuth,
  requireVerifiedAccount,
  creditsController.pay
);
v1Router.get('/notifications', requireAuth, notificationsController.list);
v1Router.patch('/notifications/:id/read', requireAuth, notificationsController.markRead);
