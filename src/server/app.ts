import express, { Router } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.ts';
import { errorHandler, sendSuccess } from './common/errors.ts';
import { authRouter } from './modules/auth/auth.controller.ts';
import { usersRouter } from './modules/users/users.controller.ts';
import { identityRouter } from './modules/identity/identity.controller.ts';
import { projectsRouter } from './modules/projects/projects.controller.ts';
import { creditRequestsRouter } from './modules/credit-requests/credit-requests.controller.ts';
import { evaluationRouter } from './modules/evaluation/evaluation.controller.ts';
import { creditsRouter } from './modules/credits/credits.controller.ts';
import { notificationsRouter } from './modules/notifications/notifications.controller.ts';
import { dashboardRouter } from './modules/dashboard/dashboard.controller.ts';
import { sandboxRouter } from './modules/integrations/sandbox.controller.ts';
import { openApiSpec } from './swagger.ts';

export function createApiApp(): express.Express {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        if (
          env.corsAllowedOrigins.length === 0 ||
          env.corsAllowedOrigins.includes(origin) ||
          origin === env.appUrl
        ) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS'));
      },
      credentials: false,
    })
  );

  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    })
  );

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Trop de tentatives. Veuillez réessayer dans quelques minutes.',
      },
    },
  });

  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  const v1 = Router();

  v1.get('/health', (_req, res) => {
    sendSuccess(res, { status: 'ok', service: 'FoundCredit API v1' });
  });

  v1.use('/auth', authLimiter, authRouter);
  v1.use('/users', usersRouter);
  v1.use('/identity', identityRouter);
  v1.use('/projects', projectsRouter);
  v1.use('/credit-requests', creditRequestsRouter);
  v1.use('/credit-requests', evaluationRouter);
  v1.use('/credits', creditsRouter);
  v1.use('/notifications', notificationsRouter);
  v1.use('/dashboard', dashboardRouter);
  v1.use('/integrations/sandbox', sandboxRouter);

  app.use('/api/v1', v1);
  app.use('/api', errorHandler);

  return app;
}
