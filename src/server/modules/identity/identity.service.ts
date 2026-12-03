import crypto from 'node:crypto';
import {
  IdentityVerificationStatus,
  NotificationType,
} from '../../../shared/contracts/index.ts';
import { getDb, writeAuditLog } from '../../db/database.ts';
import { NotFoundError, UnauthorizedError } from '../../common/errors.ts';
import { halisiAdapter } from '../integrations/adapters.ts';
import { createNotification } from '../notifications/notifications.service.ts';
import { getUserProfile } from '../users/users.service.ts';
import type {
  HalisiWebhookDto,
  StartIdentityVerificationDto,
} from './identity.dto.ts';

interface IdentityRow {
  id: string;
  user_id: string;
  provider: string;
  external_reference: string;
  status: IdentityVerificationStatus;
  selfie_provided: number;
  document_type: string | null;
  failure_reason: string | null;
  provider_configured: number;
  created_at: string;
  updated_at: string;
}

export async function initiateIdentityVerification(
  userId: string,
  dto: StartIdentityVerificationDto,
  ipAddress?: string | null
) {
  const user = getUserProfile(userId);
  const adapterResult = await halisiAdapter.initiateVerification({
    userId,
    fullName: user.fullName,
    phone: user.phone,
    selfieProvided: dto.selfieProvided,
    documentType: dto.documentType,
  });

  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO identity_verifications (
      id, user_id, provider, external_reference, status, selfie_provided, document_type, failure_reason, provider_configured, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`
  ).run(
    id,
    userId,
    adapterResult.provider,
    adapterResult.externalReference,
    adapterResult.status,
    dto.selfieProvided ? 1 : 0,
    dto.documentType,
    adapterResult.providerConfigured ? 1 : 0,
    now,
    now
  );

  createNotification({
    userId,
    type: NotificationType.IDENTITY,
    title: 'Vérification Halisi initiée',
    message: adapterResult.instructions,
  });

  writeAuditLog({
    userId,
    action: 'IDENTITY_VERIFICATION_INITIATED',
    entityType: 'identity_verification',
    entityId: id,
    metadata: {
      externalReference: adapterResult.externalReference,
      providerConfigured: adapterResult.providerConfigured,
    },
    ipAddress,
  });

  return {
    verification: {
      id,
      provider: adapterResult.provider,
      externalReference: adapterResult.externalReference,
      status: adapterResult.status,
      selfieProvided: dto.selfieProvided,
      documentType: dto.documentType,
      providerConfigured: adapterResult.providerConfigured,
      failureReason: null,
      instructions: adapterResult.instructions,
      updatedAt: now,
    },
  };
}

export function getIdentityVerificationStatus(userId: string) {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, user_id, provider, external_reference, status, selfie_provided, document_type, failure_reason, provider_configured, created_at, updated_at
       FROM identity_verifications
       WHERE user_id = ?
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(userId) as unknown as IdentityRow | undefined;

  if (!row) {
    return {
      status: IdentityVerificationStatus.NOT_STARTED,
      provider: 'HALISI',
      providerConfigured: halisiAdapter.isConfigured(),
      verification: null,
    };
  }

  return {
    status: row.status,
    provider: row.provider,
    providerConfigured: row.provider_configured === 1,
    verification: {
      id: row.id,
      provider: row.provider,
      externalReference: row.external_reference,
      status: row.status,
      selfieProvided: row.selfie_provided === 1,
      documentType: row.document_type,
      failureReason: row.failure_reason,
      providerConfigured: row.provider_configured === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
  };
}

export function processHalisiWebhook(
  rawBody: string,
  signature: string,
  dto: HalisiWebhookDto
) {
  if (!halisiAdapter.verifyWebhookSignature(rawBody, signature)) {
    throw new UnauthorizedError('Signature webhook Halisi invalide.');
  }

  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, user_id, external_reference, status FROM identity_verifications WHERE external_reference = ?`
    )
    .get(dto.externalReference) as unknown as
    | { id: string; user_id: string; external_reference: string; status: string }
    | undefined;

  if (!row) {
    throw new NotFoundError('Session de vérification Halisi introuvable.');
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE identity_verifications
     SET status = ?, failure_reason = ?, updated_at = ?
     WHERE id = ?`
  ).run(dto.status, dto.failureReason ?? null, now, row.id);

  createNotification({
    userId: row.user_id,
    type: NotificationType.IDENTITY,
    title:
      dto.status === IdentityVerificationStatus.VERIFIED
        ? 'Identité vérifiée par Halisi'
        : dto.status === IdentityVerificationStatus.FAILED
        ? 'Vérification d’identité refusée'
        : 'Mise à jour de votre vérification',
    message:
      dto.status === IdentityVerificationStatus.VERIFIED
        ? 'Votre identité a été confirmée par le fournisseur Halisi.'
        : dto.failureReason || 'Veuillez consulter votre dossier de vérification.',
  });

  writeAuditLog({
    userId: row.user_id,
    action: 'IDENTITY_WEBHOOK_PROCESSED',
    entityType: 'identity_verification',
    entityId: row.id,
    metadata: { status: dto.status, externalReference: dto.externalReference },
  });

  return { updated: true, status: dto.status };
}
