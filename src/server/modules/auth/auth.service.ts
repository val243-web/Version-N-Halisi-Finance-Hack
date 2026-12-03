import crypto from 'node:crypto';
import {
  Currency,
  IdentityVerificationStatus,
  NotificationType,
  type UserProfile,
} from '../../../shared/contracts/index.ts';
import { getDb, withTransaction, writeAuditLog } from '../../db/database.ts';
import {
  AppError,
  ConflictError,
  NotFoundError,
  UnauthorizedError,
} from '../../common/errors.ts';
import {
  generateOtpCode,
  hashPassword,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
} from '../../common/security/crypto.ts';
import { smsAdapter } from '../integrations/adapters.ts';
import { createNotification } from '../notifications/notifications.service.ts';
import { env } from '../../config/env.ts';
import type {
  LoginDto,
  RegisterDto,
  RequestRecoveryDto,
  ResetPasswordDto,
  VerifyOtpDto,
} from './auth.dto.ts';

interface UserRow {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  password_hash: string;
  preferred_currency: Currency;
  phone_verified: number;
  created_at: string;
}

interface RefreshTokenRow {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: string;
  revoked_at: string | null;
}

interface OtpRow {
  id: string;
  user_id: string;
  code_hash: string;
  expires_at: string;
  consumed_at: string | null;
}

export function getLatestIdentityStatus(userId: string): IdentityVerificationStatus {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT status FROM identity_verifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`
    )
    .get(userId) as unknown as { status: IdentityVerificationStatus } | undefined;
  return row?.status ?? IdentityVerificationStatus.NOT_STARTED;
}

export function mapUserProfile(row: UserRow): UserProfile {
  return {
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email,
    preferredCurrency: row.preferred_currency,
    identityStatus: getLatestIdentityStatus(row.id),
    phoneVerified: row.phone_verified === 1,
    createdAt: row.created_at,
  };
}

function issueTokenPair(userId: string, phone: string): {
  accessToken: string;
  refreshToken: string;
} {
  const db = getDb();
  const tokenId = crypto.randomUUID();
  const refreshToken = signRefreshToken(userId, tokenId);
  const accessToken = signAccessToken(userId, phone);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  db.prepare(
    `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, revoked_at, replaced_by_token_id, created_at)
     VALUES (?, ?, ?, ?, NULL, NULL, ?)`
  ).run(tokenId, userId, hashToken(refreshToken), expiresAt, new Date().toISOString());

  return { accessToken, refreshToken };
}

export async function registerUser(dto: RegisterDto, ipAddress?: string | null) {
  const db = getDb();
  const existingPhone = db
    .prepare(`SELECT id FROM users WHERE phone = ?`)
    .get(dto.phone) as unknown as { id: string } | undefined;

  if (existingPhone) {
    throw new ConflictError('Un compte existe déjà avec ce numéro de téléphone.');
  }

  const normalizedEmail = dto.email && dto.email.trim() !== '' ? dto.email.trim().toLowerCase() : null;
  if (normalizedEmail) {
    const existingEmail = db
      .prepare(`SELECT id FROM users WHERE email = ?`)
      .get(normalizedEmail) as unknown as { id: string } | undefined;
    if (existingEmail) {
      throw new ConflictError('Cette adresse e-mail est déjà utilisée.');
    }
  }

  const userId = crypto.randomUUID();
  const now = new Date().toISOString();
  const passwordHash = hashPassword(dto.password);
  const otpCode = generateOtpCode();
  const otpId = crypto.randomUUID();
  const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const currency = dto.preferredCurrency ?? Currency.USD;

  withTransaction((tx) => {
    tx.prepare(
      `INSERT INTO users (id, full_name, phone, email, password_hash, preferred_currency, phone_verified, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`
    ).run(userId, dto.fullName.trim(), dto.phone, normalizedEmail, passwordHash, currency, now, now);

    tx.prepare(
      `INSERT INTO otp_codes (id, user_id, phone, code_hash, purpose, expires_at, consumed_at, created_at)
       VALUES (?, ?, ?, ?, 'REGISTER', ?, NULL, ?)`
    ).run(otpId, userId, dto.phone, hashToken(otpCode), otpExpiresAt, now);
  });

  const smsResult = await smsAdapter.sendOtp(dto.phone, otpCode);
  const tokens = issueTokenPair(userId, dto.phone);

  createNotification({
    userId,
    type: NotificationType.SYSTEM,
    title: 'Bienvenue sur FoundCredit',
    message:
      'Votre compte a été créé. Veuillez valider le code OTP puis lancer la vérification d’identité Halisi.',
  });

  writeAuditLog({
    userId,
    action: 'USER_REGISTERED',
    entityType: 'user',
    entityId: userId,
    metadata: { phone: dto.phone },
    ipAddress,
  });

  const createdUser = db
    .prepare(
      `SELECT id, full_name, phone, email, password_hash, preferred_currency, phone_verified, created_at
       FROM users WHERE id = ?`
    )
    .get(userId) as unknown as UserRow;

  return {
    user: mapUserProfile(createdUser),
    ...tokens,
    otpRequired: true,
    smsNotice: smsResult.devNotice ?? null,
    devOtpPreview:
      !smsResult.dispatchedExternally && env.nodeEnv !== 'production' ? otpCode : undefined,
  };
}

export function loginUser(dto: LoginDto, ipAddress?: string | null) {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, full_name, phone, email, password_hash, preferred_currency, phone_verified, created_at
       FROM users WHERE phone = ?`
    )
    .get(dto.phone) as unknown as UserRow | undefined;

  if (!row || !verifyPassword(dto.password, row.password_hash)) {
    throw new UnauthorizedError('Numéro de téléphone ou mot de passe incorrect.');
  }

  const tokens = issueTokenPair(row.id, row.phone);

  writeAuditLog({
    userId: row.id,
    action: 'USER_LOGIN',
    entityType: 'user',
    entityId: row.id,
    ipAddress,
  });

  return {
    user: mapUserProfile(row),
    ...tokens,
  };
}

export function verifyOtp(dto: VerifyOtpDto, ipAddress?: string | null) {
  const db = getDb();
  const user = db
    .prepare(
      `SELECT id, full_name, phone, email, password_hash, preferred_currency, phone_verified, created_at
       FROM users WHERE phone = ?`
    )
    .get(dto.phone) as unknown as UserRow | undefined;

  if (!user) {
    throw new NotFoundError('Aucun compte associé à ce numéro.');
  }

  const latestOtp = db
    .prepare(
      `SELECT id, user_id, code_hash, expires_at, consumed_at
       FROM otp_codes
       WHERE user_id = ? AND purpose = ? AND consumed_at IS NULL
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(user.id, dto.purpose) as unknown as OtpRow | undefined;

  if (!latestOtp) {
    throw new AppError('Aucun code OTP actif trouvé. Demandez un nouveau code.', 400, 'OTP_NOT_FOUND');
  }

  if (new Date(latestOtp.expires_at).getTime() < Date.now()) {
    throw new AppError('Le code OTP a expiré. Veuillez en demander un nouveau.', 400, 'OTP_EXPIRED');
  }

  if (latestOtp.code_hash !== hashToken(dto.code)) {
    throw new AppError('Code OTP invalide.', 400, 'OTP_INVALID');
  }

  const now = new Date().toISOString();
  withTransaction((tx) => {
    tx.prepare(`UPDATE otp_codes SET consumed_at = ? WHERE id = ?`).run(now, latestOtp.id);
    if (dto.purpose === 'REGISTER') {
      tx.prepare(`UPDATE users SET phone_verified = 1, updated_at = ? WHERE id = ?`).run(
        now,
        user.id
      );
    }
  });

  writeAuditLog({
    userId: user.id,
    action: 'OTP_VERIFIED',
    entityType: 'user',
    entityId: user.id,
    metadata: { purpose: dto.purpose },
    ipAddress,
  });

  const updated = db
    .prepare(
      `SELECT id, full_name, phone, email, password_hash, preferred_currency, phone_verified, created_at
       FROM users WHERE id = ?`
    )
    .get(user.id) as unknown as UserRow;

  return {
    verified: true,
    user: mapUserProfile(updated),
  };
}

export function rotateRefreshToken(refreshToken: string, ipAddress?: string | null) {
  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw new UnauthorizedError('Refresh token invalide ou expiré.');
  }

  const db = getDb();
  const stored = db
    .prepare(
      `SELECT id, user_id, token_hash, expires_at, revoked_at
       FROM refresh_tokens WHERE id = ? AND token_hash = ?`
    )
    .get(payload.jti, hashToken(refreshToken)) as unknown as RefreshTokenRow | undefined;

  if (!stored) {
    throw new UnauthorizedError('Session introuvable.');
  }

  if (stored.revoked_at) {
    // Token reuse detected: revoke all active sessions for this user.
    db.prepare(`UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`).run(
      new Date().toISOString(),
      stored.user_id
    );
    throw new UnauthorizedError('Session révoquée pour des raisons de sécurité.');
  }

  if (new Date(stored.expires_at).getTime() < Date.now()) {
    throw new UnauthorizedError('Session expirée, veuillez vous reconnecter.');
  }

  const user = db
    .prepare(
      `SELECT id, full_name, phone, email, password_hash, preferred_currency, phone_verified, created_at
       FROM users WHERE id = ?`
    )
    .get(stored.user_id) as unknown as UserRow | undefined;

  if (!user) {
    throw new UnauthorizedError('Compte utilisateur introuvable.');
  }

  const nextTokenId = crypto.randomUUID();
  const nextRefreshToken = signRefreshToken(user.id, nextTokenId);
  const nextAccessToken = signAccessToken(user.id, user.phone);
  const now = new Date().toISOString();
  const nextExpires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  withTransaction((tx) => {
    tx.prepare(
      `UPDATE refresh_tokens SET revoked_at = ?, replaced_by_token_id = ? WHERE id = ?`
    ).run(now, nextTokenId, stored.id);

    tx.prepare(
      `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, revoked_at, replaced_by_token_id, created_at)
       VALUES (?, ?, ?, ?, NULL, NULL, ?)`
    ).run(nextTokenId, user.id, hashToken(nextRefreshToken), nextExpires, now);
  });

  writeAuditLog({
    userId: user.id,
    action: 'SESSION_REFRESHED',
    entityType: 'refresh_token',
    entityId: nextTokenId,
    ipAddress,
  });

  return {
    accessToken: nextAccessToken,
    refreshToken: nextRefreshToken,
    user: mapUserProfile(user),
  };
}

export function logoutSession(refreshToken: string, ipAddress?: string | null) {
  const db = getDb();
  const hashed = hashToken(refreshToken);
  const row = db
    .prepare(`SELECT id, user_id FROM refresh_tokens WHERE token_hash = ?`)
    .get(hashed) as unknown as { id: string; user_id: string } | undefined;

  if (row) {
    db.prepare(`UPDATE refresh_tokens SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL`).run(
      new Date().toISOString(),
      row.id
    );
    writeAuditLog({
      userId: row.user_id,
      action: 'USER_LOGOUT',
      entityType: 'refresh_token',
      entityId: row.id,
      ipAddress,
    });
  }

  return { loggedOut: true };
}

export async function requestAccountRecovery(dto: RequestRecoveryDto) {
  const db = getDb();
  const user = db
    .prepare(`SELECT id, phone FROM users WHERE phone = ?`)
    .get(dto.phone) as unknown as { id: string; phone: string } | undefined;

  if (!user) {
    // Avoid user enumeration by returning neutral confirmation
    return {
      requested: true,
      message: 'Si ce numéro est enregistré, un code de récupération a été envoyé.',
    };
  }

  const otpCode = generateOtpCode();
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  db.prepare(
    `INSERT INTO otp_codes (id, user_id, phone, code_hash, purpose, expires_at, consumed_at, created_at)
     VALUES (?, ?, ?, ?, 'RECOVER', ?, NULL, ?)`
  ).run(crypto.randomUUID(), user.id, user.phone, hashToken(otpCode), expiresAt, now);

  const smsResult = await smsAdapter.sendOtp(user.phone, otpCode);

  return {
    requested: true,
    message: 'Un code de récupération a été émis.',
    smsNotice: smsResult.devNotice ?? null,
    devOtpPreview:
      !smsResult.dispatchedExternally && env.nodeEnv !== 'production' ? otpCode : undefined,
  };
}

export function resetAccountPassword(dto: ResetPasswordDto, ipAddress?: string | null) {
  const db = getDb();
  const user = db
    .prepare(`SELECT id FROM users WHERE phone = ?`)
    .get(dto.phone) as unknown as { id: string } | undefined;

  if (!user) {
    throw new NotFoundError('Compte introuvable.');
  }

  const latestOtp = db
    .prepare(
      `SELECT id, code_hash, expires_at
       FROM otp_codes
       WHERE user_id = ? AND purpose = 'RECOVER' AND consumed_at IS NULL
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(user.id) as unknown as { id: string; code_hash: string; expires_at: string } | undefined;

  if (!latestOtp || new Date(latestOtp.expires_at).getTime() < Date.now()) {
    throw new AppError('Code de récupération expiré ou inexistant.', 400, 'OTP_EXPIRED');
  }

  if (latestOtp.code_hash !== hashToken(dto.code)) {
    throw new AppError('Code de récupération invalide.', 400, 'OTP_INVALID');
  }

  const now = new Date().toISOString();
  const nextPasswordHash = hashPassword(dto.newPassword);

  withTransaction((tx) => {
    tx.prepare(`UPDATE otp_codes SET consumed_at = ? WHERE id = ?`).run(now, latestOtp.id);
    tx.prepare(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`).run(
      nextPasswordHash,
      now,
      user.id
    );
    // Revoke all previous refresh tokens on password reset
    tx.prepare(`UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`).run(
      now,
      user.id
    );
  });

  writeAuditLog({
    userId: user.id,
    action: 'PASSWORD_RESET',
    entityType: 'user',
    entityId: user.id,
    ipAddress,
  });

  return { reset: true };
}
