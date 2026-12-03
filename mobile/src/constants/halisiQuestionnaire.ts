import type { HalisiRiskLevel } from '../types/contracts';

export type HalisiQ001Value = 'less than 12 months' | '12-24 months' | 'Over 24 months';
export type HalisiQ002Value = 'Owner' | 'Tenant';
export type HalisiQ003Value =
  | 'Always repaid on time'
  | 'Occasional late repayments'
  | 'Previous default';
export type HalisiQ004Value =
  | 'No existing debt'
  | 'Moderate existing debt'
  | 'High existing debt';
export type HalisiQ005Value =
  | 'Stable throughout the year'
  | 'Seasonal but predictable'
  | 'Irregular or unpredictable';
export type HalisiQ006Value =
  | 'More than 6 months of expenses'
  | '1-6 months of expenses'
  | 'No meaningful reserve';
export type HalisiQ007Value =
  | 'Multiple independent income sources'
  | 'Two income sources'
  | 'Single income source';
export type HalisiQ008Value = 'Increasing' | 'Stable' | 'Declining';
export type HalisiQ009Value =
  | 'Consistently positive'
  | 'Variable but generally positive'
  | 'Frequently negative';
export type HalisiQ010Value =
  | 'Diversified customer base'
  | 'Moderately concentrated'
  | 'Highly dependent on one or few customers';

export interface HalisiAnswers {
  q001: HalisiQ001Value;
  q002: HalisiQ002Value;
  q003: HalisiQ003Value;
  q004: HalisiQ004Value;
  q005: HalisiQ005Value;
  q006: HalisiQ006Value;
  q007: HalisiQ007Value;
  q008: HalisiQ008Value;
  q009: HalisiQ009Value;
  q010: HalisiQ010Value;
}

export type HalisiQuestionKey = keyof HalisiAnswers;

export interface HalisiQuestionDefinition<K extends HalisiQuestionKey = HalisiQuestionKey> {
  key: K;
  titleFr: string;
  options: ReadonlyArray<{
    labelFr: string;
    valueEn: HalisiAnswers[K];
  }>;
}

/**
 * Questionnaire officiel HALISI Finance API v1.0
 * Produit fixé : "Small Business Growth" | Devise officielle : "USD"
 * 10 questions exactes (q001..q010), 1 option par question, valeurs EN strictes.
 */
export const HALISI_QUESTIONS: ReadonlyArray<HalisiQuestionDefinition> = [
  {
    key: 'q001',
    titleFr: 'Durée du prêt',
    options: [
      { labelFr: 'Moins de 12 mois', valueEn: 'less than 12 months' },
      { labelFr: '12 à 24 mois', valueEn: '12-24 months' },
      { labelFr: 'Plus de 24 mois', valueEn: 'Over 24 months' },
    ],
  },
  {
    key: 'q002',
    titleFr: 'Statut résidentiel',
    options: [
      { labelFr: 'Propriétaire', valueEn: 'Owner' },
      { labelFr: 'Locataire', valueEn: 'Tenant' },
    ],
  },
  {
    key: 'q003',
    titleFr: 'Historique de remboursement des prêts',
    options: [
      { labelFr: 'Toujours remboursés à temps', valueEn: 'Always repaid on time' },
      { labelFr: 'Retards occasionnels', valueEn: 'Occasional late repayments' },
      { labelFr: 'Défaut de paiement antérieur', valueEn: 'Previous default' },
    ],
  },
  {
    key: 'q004',
    titleFr: 'Dettes existantes',
    options: [
      { labelFr: 'Aucune dette', valueEn: 'No existing debt' },
      { labelFr: 'Endettement modéré', valueEn: 'Moderate existing debt' },
      { labelFr: 'Endettement élevé', valueEn: 'High existing debt' },
    ],
  },
  {
    key: 'q005',
    titleFr: 'Stabilité des revenus',
    options: [
      { labelFr: "Stables toute l'année", valueEn: 'Stable throughout the year' },
      { labelFr: 'Saisonniers mais prévisibles', valueEn: 'Seasonal but predictable' },
      { labelFr: 'Irréguliers ou imprévisibles', valueEn: 'Irregular or unpredictable' },
    ],
  },
  {
    key: 'q006',
    titleFr: "Épargne ou réserve d'urgence",
    options: [
      { labelFr: 'Plus de 6 mois de dépenses', valueEn: 'More than 6 months of expenses' },
      { labelFr: '1 à 6 mois de dépenses', valueEn: '1-6 months of expenses' },
      { labelFr: 'Pas de réserve significative', valueEn: 'No meaningful reserve' },
    ],
  },
  {
    key: 'q007',
    titleFr: 'Diversification des revenus',
    options: [
      { labelFr: 'Plusieurs sources indépendantes', valueEn: 'Multiple independent income sources' },
      { labelFr: 'Deux sources de revenus', valueEn: 'Two income sources' },
      { labelFr: 'Une seule source de revenus', valueEn: 'Single income source' },
    ],
  },
  {
    key: 'q008',
    titleFr: "Évolution du chiffre d'affaires",
    options: [
      { labelFr: 'En hausse', valueEn: 'Increasing' },
      { labelFr: 'Stable', valueEn: 'Stable' },
      { labelFr: 'En baisse', valueEn: 'Declining' },
    ],
  },
  {
    key: 'q009',
    titleFr: "Flux de trésorerie d'exploitation",
    options: [
      { labelFr: 'Toujours positifs', valueEn: 'Consistently positive' },
      { labelFr: 'Variables mais généralement positifs', valueEn: 'Variable but generally positive' },
      { labelFr: 'Souvent négatifs', valueEn: 'Frequently negative' },
    ],
  },
  {
    key: 'q010',
    titleFr: 'Concentration de la clientèle',
    options: [
      { labelFr: 'Clientèle diversifiée', valueEn: 'Diversified customer base' },
      { labelFr: 'Clientèle modérément concentrée', valueEn: 'Moderately concentrated' },
      {
        labelFr: 'Forte dépendance à un ou quelques clients',
        valueEn: 'Highly dependent on one or few customers',
      },
    ],
  },
];

export const REQUIRED_HALISI_KEYS: ReadonlyArray<HalisiQuestionKey> = [
  'q001',
  'q002',
  'q003',
  'q004',
  'q005',
  'q006',
  'q007',
  'q008',
  'q009',
  'q010',
];

export function isHalisiAnswersComplete(
  answers: Partial<HalisiAnswers>
): answers is HalisiAnswers {
  return REQUIRED_HALISI_KEYS.every((key) => Boolean(answers[key]));
}

export const HALISI_MANDATORY_DISCLAIMER =
  'Cette évaluation est indicative. Elle ne constitue ni une approbation ni un refus de prêt.';

export function getHalisiRiskDisplay(risk: HalisiRiskLevel | string | undefined): {
  labelFr: string;
  color: string;
  bgColor: string;
} {
  switch (risk) {
    case 'low':
      return { labelFr: 'Faible', color: '#10B981', bgColor: '#ECFDF5' };
    case 'medium':
      return { labelFr: 'Moyen', color: '#F59E0B', bgColor: '#FFFBEB' };
    case 'high':
      return { labelFr: 'Élevé', color: '#DC2626', bgColor: '#FEF2F2' };
    default:
      return { labelFr: 'Indicatif', color: '#8B1E3F', bgColor: '#FAF4F5' };
  }
}
