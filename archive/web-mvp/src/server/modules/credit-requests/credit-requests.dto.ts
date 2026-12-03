import { z } from 'zod';

export const createCreditRequestDto = z.object({
  projectId: z.string().uuid('Identifiant de projet invalide.'),
  requestedAmount: z.coerce
    .number()
    .positive('Le montant demandé doit être supérieur à 0.'),
  durationMonths: z.coerce
    .number()
    .int()
    .min(1, 'La durée minimale est de 1 mois.')
    .max(36, 'La durée maximale est de 36 mois.'),
  purpose: z
    .string()
    .trim()
    .min(10, 'Veuillez préciser le motif du financement (au moins 10 caractères).')
    .max(500),
});

export type CreateCreditRequestDto = z.infer<typeof createCreditRequestDto>;
