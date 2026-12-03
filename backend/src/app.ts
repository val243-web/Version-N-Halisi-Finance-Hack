import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.ts';
import { v1Router } from './routes/v1.routes.ts';
import { errorHandler } from './utils/errors.ts';

export function createBackendApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.corsAllowedOrigins.length === 0 || env.corsAllowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS'));
      },
      credentials: false,
    })
  );

  // Support up to 12MB JSON payloads for HALISI JPEG Base64 (max 8,000,000 chars)
  app.use(express.json({ limit: '12mb' }));
  app.use('/api/v1', v1Router);
  app.use('/api', errorHandler);

  return app;
}
