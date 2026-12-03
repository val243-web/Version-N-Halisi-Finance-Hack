import {
  CreditRequestStatus,
  Currency,
  IdentityVerificationStatus,
  ProjectPathway,
  ProjectSector,
  ProjectStatus,
  RepaymentInstallmentStatus,
} from '../../shared/contracts/index.ts';

export function formatMoney(amount: number, currency: Currency): string {
  const formatted = new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);

  return currency === Currency.USD ? `${formatted} $` : `${formatted} CDF`;
}

export function formatDateFr(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatShortDateFr(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function getSectorLabel(sector: ProjectSector): string {
  const labels: Record<ProjectSector, string> = {
    [ProjectSector.COMMERCE]: 'Commerce',
    [ProjectSector.AGRICULTURE]: 'Agriculture',
    [ProjectSector.ARTISANAT]: 'Artisanat',
    [ProjectSector.SERVICES]: 'Services',
    [ProjectSector.RESTAURATION]: 'Restauration',
    [ProjectSector.TECHNOLOGIE]: 'Technologie',
    [ProjectSector.AUTRE]: 'Autre',
  };
  return labels[sector];
}

export function getPathwayLabel(pathway: ProjectPathway): string {
  return pathway === ProjectPathway.WITH_EXISTING_CAPITAL
    ? 'Capital existant insuffisant'
    : 'Démarrage sans capital';
}

export function getProjectStatusLabel(status: ProjectStatus): string {
  const labels: Record<ProjectStatus, string> = {
    [ProjectStatus.DRAFT]: 'Brouillon',
    [ProjectStatus.READY]: 'Prêt pour demande',
    [ProjectStatus.IN_EVALUATION]: 'En cours d’évaluation',
    [ProjectStatus.FUNDED]: 'Financement accordé',
    [ProjectStatus.ARCHIVED]: 'Archivé',
  };
  return labels[status];
}

export function getCreditRequestStatusLabel(status: CreditRequestStatus): string {
  const labels: Record<CreditRequestStatus, string> = {
    [CreditRequestStatus.DRAFT]: 'Brouillon',
    [CreditRequestStatus.SUBMITTED]: 'Soumise',
    [CreditRequestStatus.UNDER_EVALUATION]: 'En cours d’analyse',
    [CreditRequestStatus.NEEDS_MORE_INFO]: 'Compléments requis',
    [CreditRequestStatus.PARTNER_REVIEW]: 'Chez le partenaire financier',
    [CreditRequestStatus.APPROVED]: 'Approuvée par partenaire',
    [CreditRequestStatus.REJECTED]: 'Non retenue',
  };
  return labels[status];
}

export function getIdentityStatusLabel(status: IdentityVerificationStatus): string {
  const labels: Record<IdentityVerificationStatus, string> = {
    [IdentityVerificationStatus.NOT_STARTED]: 'Non démarrée',
    [IdentityVerificationStatus.PENDING]: 'En attente de confirmation Halisi',
    [IdentityVerificationStatus.VERIFIED]: 'Identité vérifiée avec succès',
    [IdentityVerificationStatus.FAILED]: 'Vérification refusée',
  };
  return labels[status];
}

export function getInstallmentStatusLabel(status: RepaymentInstallmentStatus): string {
  const labels: Record<RepaymentInstallmentStatus, string> = {
    [RepaymentInstallmentStatus.UPCOMING]: 'À venir',
    [RepaymentInstallmentStatus.DUE]: 'À payer',
    [RepaymentInstallmentStatus.PAID]: 'Payé',
    [RepaymentInstallmentStatus.OVERDUE]: 'En retard',
  };
  return labels[status];
}
