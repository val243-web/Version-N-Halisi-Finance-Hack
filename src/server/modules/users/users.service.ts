import { Currency, type UserProfile } from '../../../shared/contracts/index.ts';
import { getDb, writeAuditLog } from '../../db/database.ts';
import { ConflictError, NotFoundError } from '../../common/errors.ts';
import { getLatestIdentityStatus } from '../auth/auth.service.ts';
import type { UpdateProfileDto } from './users.dto.ts';

interface UserRow {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  preferred_currency: Currency;
  phone_verified: number;
  created_at: string;
}

function toUserProfile(row: UserRow): UserProfile {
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

export function getUserProfile(userId: string): UserProfile {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, full_name, phone, email, preferred_currency, phone_verified, created_at
       FROM users WHERE id = ?`
    )
    .get(userId) as unknown as UserRow | undefined;

  if (!row) {
    throw new NotFoundError('Utilisateur introuvable.');
  }

  return toUserProfile(row);
}

export function updateUserProfile(
  userId: string,
  dto: UpdateProfileDto,
  ipAddress?: string | null
): UserProfile {
  const db = getDb();
  const current = db
    .prepare(
      `SELECT id, full_name, phone, email, preferred_currency, phone_verified, created_at
       FROM users WHERE id = ?`
    )
    .get(userId) as unknown as UserRow | undefined;

  if (!current) {
    throw new NotFoundError('Utilisateur introuvable.');
  }

  const nextEmail =
    dto.email !== undefined
      ? dto.email
        ? dto.email.trim().toLowerCase()
        : null
      : current.email;

  if (nextEmail && nextEmail !== current.email) {
    const clash = db
      .prepare(`SELECT id FROM users WHERE email = ? AND id != ?`)
      .get(nextEmail, userId) as unknown as { id: string } | undefined;
    if (clash) {
      throw new ConflictError('Cette adresse e-mail est déjà utilisée par un autre compte.');
    }
  }

  const nextName = dto.fullName ? dto.fullName.trim() : current.full_name;
  const nextCurrency = dto.preferredCurrency ?? current.preferred_currency;
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE users
     SET full_name = ?, email = ?, preferred_currency = ?, updated_at = ?
     WHERE id = ?`
  ).run(nextName, nextEmail, nextCurrency, now, userId);

  writeAuditLog({
    userId,
    action: 'USER_PROFILE_UPDATED',
    entityType: 'user',
    entityId: userId,
    ipAddress,
  });

  return getUserProfile(userId);
}
