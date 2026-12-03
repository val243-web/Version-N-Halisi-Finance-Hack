import crypto from 'node:crypto';
import {
  Currency,
  NotificationType,
  ProjectPathway,
  ProjectSector,
  ProjectStatus,
  type ProjectSummary,
} from '../../../shared/contracts/index.ts';
import {
  fromCents,
  getDb,
  toCents,
  withTransaction,
  writeAuditLog,
} from '../../db/database.ts';
import { AppError, ForbiddenError, NotFoundError } from '../../common/errors.ts';
import { createNotification } from '../notifications/notifications.service.ts';
import type { CreateProjectDto, UpdateProjectDto } from './projects.dto.ts';

interface ProjectJoinedRow {
  id: string;
  user_id: string;
  name: string;
  pathway: ProjectPathway;
  sector: ProjectSector;
  description: string;
  location: string;
  target_audience: string;
  status: ProjectStatus;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  currency: Currency;
  total_project_cost_cents: number;
  available_capital_cents: number;
  requested_financing_cents: number;
  projected_monthly_revenue_cents: number;
  projected_monthly_expenses_cents: number;
}

export interface ProjectDetail extends ProjectSummary {
  documents: Array<{
    id: string;
    title: string;
    documentType: string;
    fileName: string;
    mimeType: string;
    createdAt: string;
  }>;
}

function mapProject(row: ProjectJoinedRow): ProjectSummary {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    pathway: row.pathway,
    sector: row.sector,
    description: row.description,
    location: row.location,
    targetAudience: row.target_audience,
    status: row.status,
    financials: {
      currency: row.currency,
      totalProjectCost: fromCents(row.total_project_cost_cents),
      availableCapital: fromCents(row.available_capital_cents),
      requestedFinancing: fromCents(row.requested_financing_cents),
      projectedMonthlyRevenue: fromCents(row.projected_monthly_revenue_cents),
      projectedMonthlyExpenses: fromCents(row.projected_monthly_expenses_cents),
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createProject(
  userId: string,
  dto: CreateProjectDto,
  ipAddress?: string | null
): ProjectDetail {
  const effectiveCapital =
    dto.pathway === ProjectPathway.WITHOUT_CAPITAL ? 0 : dto.availableCapital;

  if (effectiveCapital > dto.totalProjectCost) {
    throw new AppError(
      'Le capital personnel ne peut pas dépasser le coût total du projet.',
      400,
      'INVALID_FINANCIALS'
    );
  }

  // Server-authoritative calculation of financing gap
  const totalCostCents = toCents(dto.totalProjectCost);
  const capitalCents = toCents(effectiveCapital);
  const financingCents = Math.max(0, totalCostCents - capitalCents);

  if (financingCents <= 0) {
    throw new AppError(
      'Le besoin de financement calculé est nul. Ajustez le coût total ou le capital disponible.',
      400,
      'ZERO_FINANCING_NEED'
    );
  }

  const projectId = crypto.randomUUID();
  const financialId = crypto.randomUUID();
  const now = new Date().toISOString();

  withTransaction((tx) => {
    tx.prepare(
      `INSERT INTO projects (
        id, user_id, name, pathway, sector, description, location, target_audience, status, archived_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
    ).run(
      projectId,
      userId,
      dto.name,
      dto.pathway,
      dto.sector,
      dto.description,
      dto.location,
      dto.targetAudience,
      ProjectStatus.READY,
      now,
      now
    );

    tx.prepare(
      `INSERT INTO project_financials (
        id, project_id, currency, total_project_cost_cents, available_capital_cents, requested_financing_cents, projected_monthly_revenue_cents, projected_monthly_expenses_cents, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      financialId,
      projectId,
      dto.currency,
      totalCostCents,
      capitalCents,
      financingCents,
      toCents(dto.projectedMonthlyRevenue),
      toCents(dto.projectedMonthlyExpenses),
      now
    );

    if (dto.documents && dto.documents.length > 0) {
      const insertDoc = tx.prepare(
        `INSERT INTO project_documents (id, project_id, title, document_type, file_name, mime_type, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      for (const doc of dto.documents) {
        insertDoc.run(
          crypto.randomUUID(),
          projectId,
          doc.title,
          doc.documentType,
          doc.fileName,
          doc.mimeType,
          now
        );
      }
    }
  });

  createNotification({
    userId,
    type: NotificationType.PROJECT,
    title: 'Projet créé avec succès',
    message: `Votre projet « ${dto.name} » est prêt pour une demande de financement.`,
  });

  writeAuditLog({
    userId,
    action: 'PROJECT_CREATED',
    entityType: 'project',
    entityId: projectId,
    metadata: { pathway: dto.pathway, currency: dto.currency },
    ipAddress,
  });

  return getProjectById(userId, projectId);
}

export function listUserProjects(userId: string, includeArchived = false): ProjectSummary[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT p.*, f.currency, f.total_project_cost_cents, f.available_capital_cents, f.requested_financing_cents,
              f.projected_monthly_revenue_cents, f.projected_monthly_expenses_cents
       FROM projects p
       JOIN project_financials f ON f.id = (
         SELECT f2.id FROM project_financials f2 WHERE f2.project_id = p.id ORDER BY f2.created_at DESC LIMIT 1
       )
       WHERE p.user_id = ? ${includeArchived ? '' : 'AND p.archived_at IS NULL'}
       ORDER BY p.created_at DESC`
    )
    .all(userId) as unknown as ProjectJoinedRow[];

  return rows.map(mapProject);
}

export function getProjectById(userId: string, projectId: string): ProjectDetail {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT p.*, f.currency, f.total_project_cost_cents, f.available_capital_cents, f.requested_financing_cents,
              f.projected_monthly_revenue_cents, f.projected_monthly_expenses_cents
       FROM projects p
       JOIN project_financials f ON f.id = (
         SELECT f2.id FROM project_financials f2 WHERE f2.project_id = p.id ORDER BY f2.created_at DESC LIMIT 1
       )
       WHERE p.id = ?`
    )
    .get(projectId) as unknown as ProjectJoinedRow | undefined;

  if (!row) {
    throw new NotFoundError('Projet introuvable.');
  }

  if (row.user_id !== userId) {
    throw new ForbiddenError();
  }

  const docs = db
    .prepare(
      `SELECT id, title, document_type, file_name, mime_type, created_at
       FROM project_documents WHERE project_id = ? ORDER BY created_at DESC`
    )
    .all(projectId) as unknown as Array<{
    id: string;
    title: string;
    document_type: string;
    file_name: string;
    mime_type: string;
    created_at: string;
  }>;

  return {
    ...mapProject(row),
    documents: docs.map((d) => ({
      id: d.id,
      title: d.title,
      documentType: d.document_type,
      fileName: d.file_name,
      mimeType: d.mime_type,
      createdAt: d.created_at,
    })),
  };
}

export function updateProject(
  userId: string,
  projectId: string,
  dto: UpdateProjectDto,
  ipAddress?: string | null
): ProjectDetail {
  const current = getProjectById(userId, projectId);
  const now = new Date().toISOString();

  const nextCost = dto.totalProjectCost ?? current.financials.totalProjectCost;
  const nextCapital =
    current.pathway === ProjectPathway.WITHOUT_CAPITAL
      ? 0
      : dto.availableCapital ?? current.financials.availableCapital;

  if (nextCapital > nextCost) {
    throw new AppError(
      'Le capital disponible ne peut pas dépasser le coût total.',
      400,
      'INVALID_FINANCIALS'
    );
  }

  const nextFinancing = Math.max(0, nextCost - nextCapital);

  withTransaction((tx) => {
    tx.prepare(
      `UPDATE projects
       SET name = ?, sector = ?, description = ?, location = ?, target_audience = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      dto.name ?? current.name,
      dto.sector ?? current.sector,
      dto.description ?? current.description,
      dto.location ?? current.location,
      dto.targetAudience ?? current.targetAudience,
      now,
      projectId,
      userId
    );

    tx.prepare(
      `INSERT INTO project_financials (
        id, project_id, currency, total_project_cost_cents, available_capital_cents, requested_financing_cents, projected_monthly_revenue_cents, projected_monthly_expenses_cents, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      crypto.randomUUID(),
      projectId,
      dto.currency ?? current.financials.currency,
      toCents(nextCost),
      toCents(nextCapital),
      toCents(nextFinancing),
      toCents(dto.projectedMonthlyRevenue ?? current.financials.projectedMonthlyRevenue),
      toCents(dto.projectedMonthlyExpenses ?? current.financials.projectedMonthlyExpenses),
      now
    );
  });

  writeAuditLog({
    userId,
    action: 'PROJECT_UPDATED',
    entityType: 'project',
    entityId: projectId,
    ipAddress,
  });

  return getProjectById(userId, projectId);
}

export function archiveProject(
  userId: string,
  projectId: string,
  ipAddress?: string | null
): { archived: boolean } {
  getProjectById(userId, projectId);
  const db = getDb();
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE projects SET status = ?, archived_at = ?, updated_at = ? WHERE id = ? AND user_id = ?`
  ).run(ProjectStatus.ARCHIVED, now, now, projectId, userId);

  writeAuditLog({
    userId,
    action: 'PROJECT_ARCHIVED',
    entityType: 'project',
    entityId: projectId,
    ipAddress,
  });

  return { archived: true };
}
