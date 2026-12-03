import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

// Ephemeral in-memory fallback secrets for dev preview when env vars are unset.
const devAccessSecret = crypto.randomBytes(32).toString('hex');
const devRefreshSecret = crypto.randomBytes(32).toString('hex');
const devWebhookSecret = crypto.randomBytes(32).toString('hex');

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 3000),
  appUrl: process.env.APP_URL || 'http://localhost:3000',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || devAccessSecret,
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || devRefreshSecret,
  corsAllowedOrigins: (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  halisi: {
    baseUrl: process.env.HALISI_API_BASE_URL || '',
    clientId: process.env.HALISI_CLIENT_ID || '',
    clientSecret: process.env.HALISI_CLIENT_SECRET || '',
    webhookSecret: process.env.HALISI_WEBHOOK_SECRET || devWebhookSecret,
  },
  payment: {
    baseUrl: process.env.PAYMENT_PARTNER_BASE_URL || '',
    apiKey: process.env.PAYMENT_PARTNER_API_KEY || '',
    webhookSecret: process.env.PAYMENT_WEBHOOK_SECRET || devWebhookSecret,
  },
  sms: {
    baseUrl: process.env.SMS_PROVIDER_BASE_URL || '',
    apiKey: process.env.SMS_PROVIDER_API_KEY || '',
  },
};
