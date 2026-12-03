import { z } from 'zod';
import {
  HALISI_OFFICIAL_CURRENCY,
  HALISI_Q001_VALUES,
  HALISI_Q002_VALUES,
  HALISI_Q003_VALUES,
  HALISI_Q004_VALUES,
  HALISI_Q005_VALUES,
  HALISI_Q006_VALUES,
  HALISI_Q007_VALUES,
  HALISI_Q008_VALUES,
  HALISI_Q009_VALUES,
  HALISI_Q010_VALUES,
} from '../constants/halisi.ts';

export const halisiAnswersSchema = z
  .object({
    q001: z.enum(HALISI_Q001_VALUES, {
      errorMap: () => ({ message: 'Réponse q001 (durée du prêt) invalide.' }),
    }),
    q002: z.enum(HALISI_Q002_VALUES, {
      errorMap: () => ({ message: 'Réponse q002 (statut résidentiel) invalide.' }),
    }),
    q003: z.enum(HALISI_Q003_VALUES, {
      errorMap: () => ({ message: 'Réponse q003 (historique de remboursement) invalide.' }),
    }),
    q004: z.enum(HALISI_Q004_VALUES, {
      errorMap: () => ({ message: 'Réponse q004 (dettes existantes) invalide.' }),
    }),
    q005: z.enum(HALISI_Q005_VALUES, {
      errorMap: () => ({ message: 'Réponse q005 (stabilité des revenus) invalide.' }),
    }),
    q006: z.enum(HALISI_Q006_VALUES, {
      errorMap: () => ({ message: 'Réponse q006 (épargne ou réserve) invalide.' }),
    }),
    q007: z.enum(HALISI_Q007_VALUES, {
      errorMap: () => ({ message: 'Réponse q007 (diversification des revenus) invalide.' }),
    }),
    q008: z.enum(HALISI_Q008_VALUES, {
      errorMap: () => ({ message: 'Réponse q008 (évolution chiffre d’affaires) invalide.' }),
    }),
    q009: z.enum(HALISI_Q009_VALUES, {
      errorMap: () => ({ message: 'Réponse q009 (flux de trésorerie) invalide.' }),
    }),
    q010: z.enum(HALISI_Q010_VALUES, {
      errorMap: () => ({ message: 'Réponse q010 (concentration clientèle) invalide.' }),
    }),
  })
  .strict();

export const createCreditAssessmentRequestDto = z.object({
  projectId: z.string().uuid('Identifiant de projet invalide.'),
  biometricVerificationId: z.string().uuid('Identifiant de vérification biométrique invalide.'),
  currency: z
    .literal(HALISI_OFFICIAL_CURRENCY, {
      errorMap: () => ({ message: 'Seule la devise USD est acceptée (invalid_currency).' }),
    })
    .default(HALISI_OFFICIAL_CURRENCY),
  loan_amount: z
    .number({ invalid_type_error: 'Le montant du prêt doit être un nombre.' })
    .finite('Le montant du prêt doit être un nombre fini.')
    .positive('Le montant du prêt en USD doit être strictement positif.'),
  annual_income: z
    .number({ invalid_type_error: 'Le revenu annuel doit être un nombre.' })
    .finite('Le revenu annuel doit être un nombre fini.')
    .positive('Le revenu annuel en USD doit être strictement positif.'),
  purpose: z.string().trim().min(5, 'Veuillez préciser le motif du financement (5 caractères min.).').max(500),
  answers: halisiAnswersSchema,
});

export type CreateCreditAssessmentRequestDto = z.infer<typeof createCreditAssessmentRequestDto>;
