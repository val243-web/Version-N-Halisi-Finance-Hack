import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const HEX_64_REGEX = /^[0-9a-fA-F]{64}$/;

const baseEnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().trim().optional().default(''),
  CORS_ALLOWED_ORIGINS: z.string().optional().default(''),
  JWT_ACCESS_SECRET: z.string().trim().optional().default(''),
  JWT_REFRESH_SECRET: z.string().trim().optional().default(''),
  BIOMETRIC_ENCRYPTION_KEY: z.string().trim().optional().default(''),
  BIOMETRIC_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
  HALISI_API_BASE_URL: z
    .string()
    .trim()
    .url()
    .default('https://api.halisi.ai/v1'),
  HALISI_SUBSCRIPTION_KEY: z.string().trim().optional().default(''),
  HALISI_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
  RESEND_API_KEY: z.string().trim().optional().default(''),
  MAIL_FROM: z.string().trim().optional().default('FoundCredit <onboarding@resend.dev>'),
  GEMINI_API_KEY: z.string().trim().optional().default(''),
});

export function validateEnv(rawEnv: Record<string, string | undefined> = process.env) {
  const parsed = baseEnvSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Configuration environnement invalide : ${details}`);
  }

  const data = parsed.data;
  const isProd = data.NODE_ENV === 'production';

  if (!HEX_64_REGEX.test(data.BIOMETRIC_ENCRYPTION_KEY)) {
    throw new Error(
      'BIOMETRIC_ENCRYPTION_KEY est absente ou invalide. Elle doit contenir exactement 64 caractères hexadécimaux (32 octets) pour garantir la stabilité du chiffrement biométrique.'
    );
  }

  if (isProd) {
    const missingProd: string[] = [];
    if (!data.DATABASE_URL) missingProd.push('DATABASE_URL');
    if (data.JWT_ACCESS_SECRET.length < 64) missingProd.push('JWT_ACCESS_SECRET (>= 64 caractères)');
    if (data.JWT_REFRESH_SECRET.length < 64) missingProd.push('JWT_REFRESH_SECRET (>= 64 caractères)');
    if (!data.HALISI_SUBSCRIPTION_KEY) missingProd.push('HALISI_SUBSCRIPTION_KEY');
    if (!data.RESEND_API_KEY) missingProd.push('RESEND_API_KEY');
    if (!data.MAIL_FROM) missingProd.push('MAIL_FROM');

    if (missingProd.length > 0) {
      throw new Error(
        `Démarrage en production refusé. Variables obligatoires manquantes ou invalides : ${missingProd.join(', ')}.`
      );
    }
  } else {
    if (data.JWT_ACCESS_SECRET.length < 32) {
      throw new Error(
        'JWT_ACCESS_SECRET doit être définie dans backend/.env (minimum 32 caractères en développement, 64 en production).'
      );
    }
    if (data.JWT_REFRESH_SECRET.length < 32) {
      throw new Error(
        'JWT_REFRESH_SECRET doit être définie dans backend/.env (minimum 32 caractères en développement, 64 en production).'
      );
    }
  }

  return {
    port: data.PORT,
    nodeEnv: data.NODE_ENV,
    databaseUrl: data.DATABASE_URL,
    corsAllowedOrigins: data.CORS_ALLOWED_ORIGINS.split(',')
      .map((o) => o.trim())
      .filter(Boolean),
    jwtAccessSecret: data.JWT_ACCESS_SECRET,
    jwtRefreshSecret: data.JWT_REFRESH_SECRET,
    biometricEncryptionKey: data.BIOMETRIC_ENCRYPTION_KEY,
    biometricRetentionDays: data.BIOMETRIC_RETENTION_DAYS,
    halisi: {
      baseUrl: data.HALISI_API_BASE_URL.replace(/\/$/, ''),
      subscriptionKey: data.HALISI_SUBSCRIPTION_KEY,
      timeoutMs: data.HALISI_TIMEOUT_MS,
    },
    resendApiKey: data.RESEND_API_KEY,
    mailFrom: data.MAIL_FROM,
    geminiApiKey: data.GEMINI_API_KEY,
  };
}

export const env = validateEnv();
