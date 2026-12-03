import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const fallbackAccessSecret = crypto.randomBytes(32).toString('hex');
const fallbackRefreshSecret = crypto.randomBytes(32).toString('hex');
const fallbackBiometricKey = crypto.randomBytes(32).toString('hex');

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL || '',
  corsAllowedOrigins: (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || fallbackAccessSecret,
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || fallbackRefreshSecret,
  biometricEncryptionKey: process.env.BIOMETRIC_ENCRYPTION_KEY || fallbackBiometricKey,
  biometricRetentionDays: Number(process.env.BIOMETRIC_RETENTION_DAYS || 30),
  halisi: {
    baseUrl: (process.env.HALISI_API_BASE_URL || 'https://api.halisi.ai/v1').replace(/\/$/, ''),
    subscriptionKey: process.env.HALISI_SUBSCRIPTION_KEY || '',
    timeoutMs: Number(process.env.HALISI_TIMEOUT_MS || 15000),
  },
  geminiApiKey: process.env.GEMINI_API_KEY || '',
};
