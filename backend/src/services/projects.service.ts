import { prisma } from '../repositories/prisma.ts';
import { AppError, ForbiddenError, NotFoundError } from '../utils/errors.ts';

export async function createProject(
  userId: string,
  input: {
    name: string;
    pathway: 'WITH_EXISTING_CAPITAL' | 'WITHOUT_CAPITAL';
    sector: 'COMMERCE' | 'AGRICULTURE' | 'ARTISANAT' | 'SERVICES' | 'RESTAURATION' | 'TECHNOLOGIE' | 'AUTRE';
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
    include: { financials: { orderBy: { createdAt: 'desc' }, take: 1 } },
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
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}
