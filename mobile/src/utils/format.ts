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

export function getInstallmentStatusLabel(status: 'UPCOMING' | 'DUE' | 'PAID' | 'OVERDUE' | string): string {
  const labels: Record<string, string> = {
    PAID: 'Payé',
    DUE: 'À payer',
    UPCOMING: 'À venir',
    OVERDUE: 'En retard',
  };
  return labels[status] ?? status;
}

export function getDocumentCategoryLabel(category: string): string {
  const labels: Record<string, string> = {
    DEVIS: 'Devis fournisseur',
    BUDGET: 'Budget détaillé',
    IDENTITE: 'Pièce complémentaire',
    AUTRE: 'Autre document',
  };
  return labels[category] ?? category;
}

export const CDF_PER_USD_INDICATIVE = 2850;

export function convertToUsdIndicative(amount: number, currency: CurrencyCode): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (currency === 'USD') return Math.round(amount);
  return Math.max(1, Math.round(amount / CDF_PER_USD_INDICATIVE));
}

