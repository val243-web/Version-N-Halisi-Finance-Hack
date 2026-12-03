import crypto from 'node:crypto';
import {
  CreditRequestStatus,
  Currency,
  NotificationType,
  ProjectStatus,
  type CreditRequestSummary,
} from '../../../shared/contracts/index.ts';
import {
  fromCents,
  getDb,
  toCents,
  withTransaction,
  writeAuditLog,
} from '../../db/database.ts';
import { AppError, ForbiddenError, NotFoundError } from '../../common/errors.ts';
import { getProjectById } from '../projects/projects.service.ts';
import { createNotification } from '../notifications/notifications.service.ts';
import type { CreateCreditRequestDto } from './credit-requests.dto.ts';

interface CreditRequestRow {
  id: string;
  project_id: string;
  user_id: string;
  requested_amount_cents: number;
  currency: Currency;
  duration_months: number;
  purpose: string;
  status: CreditRequestStatus;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapCreditRequest(row: CreditRequestRow): CreditRequestSummary {
  return {
    id: row.id,
    projectId: row.project_id,
    userId: row.user_id,
    requestedAmount: fromCents(row.requested_amount_cents),
    currency: row.currency,
    durationMonths: row.duration_months,
    purpose: row.purpose,
    status: row.status,
    submittedAt: row.submitted_at,
    createdAt: row.created_at,
  };
}

export function createCreditRequest(
  userId: string,
  dto: CreateCreditRequestDto,
  ipAddress?: string | null
): CreditRequestSummary {
  const project = getProjectById(userId, dto.projectId);

  if (project.status === ProjectStatus.ARCHIVED) {
    throw new AppError('Impossible de créer une demande sur un projet archivé.', 400, 'PROJECT_ARCHIVED');
  }

  // Server-side validation: requested amount cannot exceed project's calculated financing need
  if (dto.requestedAmount > project.financials.requestedFinancing) {
    throw new AppError(
      `Le montant demandé (${dto.requestedAmount} ${project.financials.currency}) ne peut pas dépasser le besoin de financement déclaré du projet (${project.financials.requestedFinancing} ${project.financials.currency}).`,
      400,
      'AMOUNT_EXCEEDS_PROJECT_NEED'
    );
  }

  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO credit_requests (
      id, project_id, user_id, requested_amount_cents, currency, duration_months, purpose, status, submitted_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
  ).run(
    id,
    project.id,
    userId,
    toCents(dto.requestedAmount),
    project.financials.currency,
    dto.durationMonths,
    dto.purpose,
    CreditRequestStatus.DRAFT,
    now,
    now
  );

  writeAuditLog({
    userId,
    action: 'CREDIT_REQUEST_CREATED',
    entityType: 'credit_request',
    entityId: id,
    metadata: { projectId: project.id, requestedAmount: dto.requestedAmount },
    ipAddress,
  });

  return getCreditRequestById(userId, id);
}

export function listCreditRequests(userId: string): CreditRequestSummary[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM credit_requests WHERE user_id = ? ORDER BY created_at DESC`
    )
    .all(userId) as unknown as CreditRequestRow[];

  return rows.map(mapCreditRequest);
}

export function getCreditRequestById(userId: string, requestId: string): CreditRequestSummary {
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM credit_requests WHERE id = ?`)
    .get(requestId) as unknown as CreditRequestRow | undefined;

  if (!row) {
    throw new NotFoundError('Demande de crédit introuvable.');
  }
  if (row.user_id !== userId) {
    throw new ForbiddenError();
  }

  return mapCreditRequest(row);
}

export function submitCreditRequest(
  userId: string,
  requestId: string,
  ipAddress?: string | null
): CreditRequestSummary {
  const existing = getCreditRequestById(userId, requestId);

  if (existing.status !== CreditRequestStatus.DRAFT && existing.status !== CreditRequestStatus.NEEDS_MORE_INFO) {
    throw new AppError(
      'Cette demande a déjà été soumise.',
      400,
      'ALREADY_SUBMITTED'
    );
  }

  const now = new Date().toISOString();

  withTransaction((tx) => {
    tx.prepare(
      `UPDATE credit_requests
       SET status = ?, submitted_at = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(CreditRequestStatus.SUBMITTED, now, now, requestId, userId);

    tx.prepare(
      `UPDATE projects SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?`
    ).run(ProjectStatus.IN_EVALUATION, now, existing.projectId, userId);
  });

  createNotification({
    userId,
    type: NotificationType.CREDIT_REQUEST,
    title: 'Demande de crédit soumise',
    message: `Votre demande de ${existing.requestedAmount} ${existing.currency} sur ${existing.durationMonths} mois a été transmise pour évaluation.`,
  });

  writeAuditLog({
    userId,
    action: 'CREDIT_REQUEST_SUBMITTED',
    entityType: 'credit_request',
    entityId: requestId,
    ipAddress,
  });

  return getCreditRequestById(userId, requestId);
}
