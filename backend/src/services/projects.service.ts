import { prisma } from '../repositories/prisma.ts';
import { AppError, ForbiddenError, NotFoundError } from '../utils/errors.ts';

type ProjectSector =
  | 'COMMERCE'
  | 'AGRICULTURE'
  | 'ARTISANAT'
  | 'SERVICES'
  | 'RESTAURATION'
  | 'TECHNOLOGIE'
  | 'AUTRE';

export async function createProject(
  userId: string,
  input: {
    name: string;
    pathway: 'WITH_EXISTING_CAPITAL' | 'WITHOUT_CAPITAL';
    sector: ProjectSector;
    description: string;
    location: string;
    targetAudience: string;
    currency: 'USD' | 'CDF';
    totalProjectCost: number;
    availableCapital: number;
    projectedMonthlyRevenue: number;
    projectedMonthlyExpenses: number;
  }
) {
  const effectiveCapital = input.pathway === 'WITHOUT_CAPITAL' ? 0 : input.availableCapital;
  const requestedFinancing = Math.max(0, input.totalProjectCost - effectiveCapital);

  if (requestedFinancing <= 0) {
    throw new AppError(
      'Le besoin de financement calculé doit être supérieur à 0.',
      400,
      'ZERO_FINANCING_NEED'
    );
  }

  const project = await prisma.$transaction(async (tx) => {
    const created = await tx.project.create({
      data: {
        userId,
        name: input.name,
        pathway: input.pathway,
        sector: input.sector,
        description: input.description,
        location: input.location,
        targetAudience: input.targetAudience,
        status: 'READY',
        financials: {
          create: {
            currency: input.currency,
            totalProjectCost: input.totalProjectCost,
            availableCapital: effectiveCapital,
            requestedFinancing,
            projectedMonthlyRevenue: input.projectedMonthlyRevenue,
            projectedMonthlyExpenses: input.projectedMonthlyExpenses,
          },
        },
      },
      include: {
        financials: { orderBy: { createdAt: 'desc' }, take: 1 },
        documents: { orderBy: { createdAt: 'desc' } },
      },
    });

    await tx.notification.create({
      data: {
        userId,
        type: 'PROJECT',
        title: 'Projet créé avec succès',
        message: `Votre projet « ${input.name} » est prêt pour une demande de financement.`,
      },
    });

    return created;
  });

  return formatProject(project);
}

export async function listUserProjects(userId: string) {
  const projects = await prisma.project.findMany({
    where: { userId, archivedAt: null },
    include: {
      financials: { orderBy: { createdAt: 'desc' }, take: 1 },
      documents: { orderBy: { createdAt: 'desc' } },
    },
    orderBy: { createdAt: 'desc' },
  });
  return projects.map(formatProject);
}

export async function getProjectById(userId: string, projectId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      financials: { orderBy: { createdAt: 'desc' }, take: 1 },
      documents: { orderBy: { createdAt: 'desc' } },
    },
  });

  if (!project) throw new NotFoundError('Projet introuvable.');
  if (project.userId !== userId) throw new ForbiddenError();

  return formatProject(project);
}

export async function updateProject(
  userId: string,
  projectId: string,
  input: {
    name?: string;
    pathway?: 'WITH_EXISTING_CAPITAL' | 'WITHOUT_CAPITAL';
    sector?: ProjectSector;
    description?: string;
    location?: string;
    targetAudience?: string;
    currency?: 'USD' | 'CDF';
    totalProjectCost?: number;
    availableCapital?: number;
    projectedMonthlyRevenue?: number;
    projectedMonthlyExpenses?: number;
  }
) {
  const existing = await prisma.project.findUnique({
    where: { id: projectId },
    include: { financials: { orderBy: { createdAt: 'desc' }, take: 1 } },
  });

  if (!existing) throw new NotFoundError('Projet introuvable.');
  if (existing.userId !== userId) throw new ForbiddenError();
  if (existing.archivedAt) {
    throw new AppError('Un projet archivé ne peut plus être modifié.', 400, 'PROJECT_ARCHIVED');
  }

  const nextPathway = input.pathway ?? existing.pathway;
  const currentFin = existing.financials[0];
  const nextCurrency = input.currency ?? currentFin?.currency ?? 'USD';
  const nextTotal =
    input.totalProjectCost ?? (currentFin ? Number(currentFin.totalProjectCost.toString()) : 0);
  const rawCapital =
    input.availableCapital ?? (currentFin ? Number(currentFin.availableCapital.toString()) : 0);
  const nextCapital = nextPathway === 'WITHOUT_CAPITAL' ? 0 : rawCapital;
  const nextRequested = Math.max(0, nextTotal - nextCapital);

  if (nextRequested <= 0) {
    throw new AppError(
      'Le besoin de financement calculé doit être supérieur à 0.',
      400,
      'ZERO_FINANCING_NEED'
    );
  }

  const nextRev =
    input.projectedMonthlyRevenue ??
    (currentFin ? Number(currentFin.projectedMonthlyRevenue.toString()) : 0);
  const nextExp =
    input.projectedMonthlyExpenses ??
    (currentFin ? Number(currentFin.projectedMonthlyExpenses.toString()) : 0);

  const updated = await prisma.$transaction(async (tx) => {
    await tx.project.update({
      where: { id: projectId },
      data: {
        name: input.name,
        pathway: nextPathway,
        sector: input.sector,
        description: input.description,
        location: input.location,
        targetAudience: input.targetAudience,
      },
    });

    if (currentFin) {
      await tx.projectFinancial.update({
        where: { id: currentFin.id },
        data: {
          currency: nextCurrency,
          totalProjectCost: nextTotal,
          availableCapital: nextCapital,
          requestedFinancing: nextRequested,
          projectedMonthlyRevenue: nextRev,
          projectedMonthlyExpenses: nextExp,
        },
      });
    } else {
      await tx.projectFinancial.create({
        data: {
          projectId,
          currency: nextCurrency,
          totalProjectCost: nextTotal,
          availableCapital: nextCapital,
          requestedFinancing: nextRequested,
          projectedMonthlyRevenue: nextRev,
          projectedMonthlyExpenses: nextExp,
        },
      });
    }

    return tx.project.findUniqueOrThrow({
      where: { id: projectId },
      include: {
        financials: { orderBy: { createdAt: 'desc' }, take: 1 },
        documents: { orderBy: { createdAt: 'desc' } },
      },
    });
  });

  return formatProject(updated);
}

export async function addProjectDocument(
  userId: string,
  projectId: string,
  input: {
    title: string;
    category: 'DEVIS' | 'BUDGET' | 'IDENTITE' | 'AUTRE';
    fileUriOrNote: string;
  }
) {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) throw new NotFoundError('Projet introuvable.');
  if (project.userId !== userId) throw new ForbiddenError();

  const doc = await prisma.projectDocument.create({
    data: {
      projectId,
      title: input.title,
      documentType: input.category,
      fileName: input.fileUriOrNote,
      mimeType: 'text/plain',
    },
  });

  return {
    id: doc.id,
    projectId: doc.projectId,
    title: doc.title,
    category: doc.documentType,
    fileUriOrNote: doc.fileName,
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function deleteProjectDocument(
  userId: string,
  projectId: string,
  documentId: string
) {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) throw new NotFoundError('Projet introuvable.');
  if (project.userId !== userId) throw new ForbiddenError();

  const doc = await prisma.projectDocument.findUnique({ where: { id: documentId } });
  if (!doc || doc.projectId !== projectId) {
    throw new NotFoundError('Justificatif introuvable.');
  }

  await prisma.projectDocument.delete({ where: { id: documentId } });
  return { deleted: true, id: documentId };
}

export async function archiveProject(userId: string, projectId: string) {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) throw new NotFoundError('Projet introuvable.');
  if (project.userId !== userId) throw new ForbiddenError();

  await prisma.project.update({
    where: { id: projectId },
    data: { archivedAt: new Date(), status: 'ARCHIVED' },
  });

  return { archived: true, id: projectId };
}

function formatProject(p: {
  id: string;
  userId: string;
  name: string;
  pathway: string;
  sector: string;
  description: string;
  location: string;
  targetAudience: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  financials: Array<{
    currency: string;
    totalProjectCost: { toString(): string };
    availableCapital: { toString(): string };
    requestedFinancing: { toString(): string };
    projectedMonthlyRevenue: { toString(): string };
    projectedMonthlyExpenses: { toString(): string };
  }>;
  documents?: Array<{
    id: string;
    title: string;
    documentType: string;
    fileName: string;
    mimeType: string;
    createdAt: Date;
  }>;
}) {
  const fin = p.financials[0];
  return {
    id: p.id,
    userId: p.userId,
    name: p.name,
    pathway: p.pathway,
    sector: p.sector,
    description: p.description,
    location: p.location,
    targetAudience: p.targetAudience,
    status: p.status,
    financials: fin
      ? {
          currency: fin.currency,
          totalProjectCost: Number(fin.totalProjectCost.toString()),
          availableCapital: Number(fin.availableCapital.toString()),
          requestedFinancing: Number(fin.requestedFinancing.toString()),
          projectedMonthlyRevenue: Number(fin.projectedMonthlyRevenue.toString()),
          projectedMonthlyExpenses: Number(fin.projectedMonthlyExpenses.toString()),
        }
      : null,
    documents: (p.documents ?? []).map((d) => ({
      id: d.id,
      title: d.title,
      category: d.documentType,
      fileUriOrNote: d.fileName,
      createdAt: d.createdAt.toISOString(),
    })),
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}
