import type { HalisiRiskLevel } from '../types/contracts';

export type HalisiQuestionKey =
  | 'q001'
  | 'q002'
  | 'q003'
  | 'q004'
  | 'q005'
  | 'q006'
  | 'q007'
  | 'q008'
  | 'q009'
  | 'q010';

export type HalisiAnswers = Record<HalisiQuestionKey, string>;

export interface HalisiQuestionDefinition {
  key: HalisiQuestionKey;
  titleFr: string;
  options: ReadonlyArray<{
    labelFr: string;
    valueEn: string;
  }>;
}

/**
 * Questionnaire officiel HALISI Finance API v1.0
 * Produit fixé : "Small Business Growth" | Devise officielle : "USD"
 * 10 questions exactes (q001..q010). Les libellés UI sont en français,
 * les valeurs envoyées à l'API sont strictement les chaînes anglaises officielles.
 */
export const HALISI_QUESTIONS: ReadonlyArray<HalisiQuestionDefinition> = [
  {
    key: 'q001',
    titleFr: "Depuis combien de temps votre entreprise est-elle en activité ?",
    options: [
      { labelFr: 'Moins de 12 mois', valueEn: 'less than 12 months' },
      { labelFr: '12 à 24 mois', valueEn: '12-24 months' },
      { labelFr: 'Plus de 24 mois', valueEn: 'Over 24 months' },
    ],
  },
  {
    key: 'q002',
    titleFr: 'Quel est votre statut de résidence ou de logement ?',
    options: [
      { labelFr: 'Propriétaire', valueEn: 'Owner' },
      { labelFr: 'Locataire', valueEn: 'Tenant' },
      { labelFr: 'Logement familial / sans frais', valueEn: 'Family / rent-free' },
    ],
  },
  {
    key: 'q003',
    titleFr: 'Quel est votre historique de remboursement de dettes ou crédits ?',
    options: [
      { labelFr: 'Toujours remboursé à temps', valueEn: 'Always repaid on time' },
      { labelFr: 'Retards mineurs occasionnels', valueEn: 'Occasional minor delays' },
      { labelFr: 'Retards fréquents ou incidents passés', valueEn: 'Frequent delays or past defaults' },
      { labelFr: 'Aucun historique de crédit', valueEn: 'No prior credit history' },
    ],
  },
  {
    key: 'q004',
    titleFr: 'Quelle proportion de vos revenus est consacrée aux dettes existantes ?',
    options: [
      { labelFr: 'Aucune dette existante', valueEn: 'No existing debt' },
      { labelFr: 'Moins de 25 % des revenus', valueEn: 'Less than 25% of income' },
      { labelFr: '25 % à 50 % des revenus', valueEn: '25-50% of income' },
      { labelFr: 'Plus de 50 % des revenus', valueEn: 'Over 50% of income' },
    ],
  },
  {
    key: 'q005',
    titleFr: 'Comment évalueriez-vous la stabilité des revenus de votre activité ?',
    options: [
      { labelFr: 'Stable tout au long de l’année', valueEn: 'Stable throughout the year' },
      { labelFr: 'Saisonnière mais prévisible', valueEn: 'Seasonal but predictable' },
      { labelFr: 'Très irrégulière ou imprévisible', valueEn: 'Highly irregular or unpredictable' },
    ],
  },
  {
    key: 'q006',
    titleFr: "De combien de mois d'épargne ou de réserve de trésorerie disposez-vous ?",
    options: [
      { labelFr: 'Plus de 6 mois de charges', valueEn: 'More than 6 months of expenses' },
      { labelFr: '2 à 6 mois de charges', valueEn: '2-6 months of expenses' },
      { labelFr: "Moins de 2 mois de charges", valueEn: 'Less than 2 months of expenses' },
      { labelFr: 'Aucune réserve financière', valueEn: 'No financial reserves' },
    ],
  },
  {
    key: 'q007',
    titleFr: 'Vos sources de revenus sont-elles diversifiées ?',
    options: [
      { labelFr: 'Plusieurs sources de revenus indépendantes', valueEn: 'Multiple independent income sources' },
      { labelFr: 'Activité principale avec revenu complémentaire', valueEn: 'Primary business with secondary income' },
      { labelFr: 'Une seule source de revenus', valueEn: 'Single income source only' },
    ],
  },
  {
    key: 'q008',
    titleFr: 'Quelle est la tendance de votre chiffre d’affaires sur les 6 derniers mois ?',
    options: [
      { labelFr: 'En hausse', valueEn: 'Increasing' },
      { labelFr: 'Stable', valueEn: 'Stable' },
      { labelFr: 'En baisse', valueEn: 'Decreasing' },
    ],
  },
  {
    key: 'q009',
    titleFr: 'Quel est le niveau de rentabilité (bénéfice net) de votre entreprise ?',
    options: [
      { labelFr: 'Toujours positif', valueEn: 'Consistently positive' },
      { labelFr: 'À l’équilibre / marge variable', valueEn: 'Break-even / variable margins' },
      { labelFr: 'Actuellement déficitaire', valueEn: 'Currently operating at a loss' },
    ],
  },
  {
    key: 'q010',
    titleFr: 'Comment est structurée votre base de clients ?',
    options: [
      { labelFr: 'Clientèle diversifiée', valueEn: 'Diversified customer base' },
      { labelFr: 'Concentration modérée', valueEn: 'Moderate customer concentration' },
      { labelFr: 'Très dépendante d’un ou de quelques clients', valueEn: 'Highly dependent on one or few customers' },
    ],
  },
];

export const INITIAL_HALISI_ANSWERS: HalisiAnswers = {
  q001: 'less than 12 months',
  q002: 'Tenant',
  q003: 'No prior credit history',
  q004: 'No existing debt',
  q005: 'Stable throughout the year',
  q006: '2-6 months of expenses',
  q007: 'Primary business with secondary income',
  q008: 'Increasing',
  q009: 'Consistently positive',
  q010: 'Diversified customer base',
};

export const HALISI_MANDATORY_DISCLAIMER =
  'Cette évaluation est indicative. Elle ne constitue ni une approbation ni un refus de prêt.';

export function getHalisiRiskDisplay(risk: HalisiRiskLevel | string | undefined): {
  labelFr: string;
  color: string;
  bgColor: string;
} {
  switch (risk) {
    case 'low':
      return { labelFr: 'Risque faible', color: '#10B981', bgColor: '#ECFDF5' };
    case 'medium':
      return { labelFr: 'Risque moyen', color: '#F59E0B', bgColor: '#FFFBEB' };
    case 'high':
      return { labelFr: 'Risque élevé', color: '#DC2626', bgColor: '#FEF2F2' };
    default:
      return { labelFr: 'Évaluation indicative', color: '#8B1E3F', bgColor: '#FAF4F5' };
  }
}
