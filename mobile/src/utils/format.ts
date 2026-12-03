import type { CurrencyCode, ProjectSector, ProjectStatus } from '../types/contracts';

export function formatMoney(amount: number, currency: CurrencyCode = 'USD'): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  if (currency === 'CDF') {
    return `${Math.round(safeAmount).toLocaleString('fr-FR')} FC`;
  }
  return `${safeAmount.toLocaleString('fr-FR', {
    minimumFractionDigits: safeAmount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })} $`;
}

export function formatDateFr(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getSectorLabel(sector: ProjectSector): string {
  const labels: Record<ProjectSector, string> = {
    COMMERCE: 'Commerce',
    AGRICULTURE: 'Agriculture',
    ARTISANAT: 'Artisanat',
    SERVICES: 'Services',
    RESTAURATION: 'Restauration',
    TECHNOLOGIE: 'Technologie',
    AUTRE: 'Autre',
  };
  return labels[sector] ?? sector;
}

export function getProjectStatusLabel(status: ProjectStatus): string {
  const labels: Record<ProjectStatus, string> = {
    DRAFT: 'Brouillon',
    READY: 'Prêt pour demande',
    IN_EVALUATION: 'En cours d’évaluation',
    FUNDED: 'Financé',
    ARCHIVED: 'Archivé',
  };
  return labels[status] ?? status;
}

export function getProjectProgressPercent(status: ProjectStatus): number {
  switch (status) {
    case 'FUNDED':
      return 100;
    case 'IN_EVALUATION':
      return 75;
    case 'READY':
      return 50;
    default:
      return 25;
  }
}
