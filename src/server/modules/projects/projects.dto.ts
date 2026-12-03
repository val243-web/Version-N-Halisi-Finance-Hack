import { z } from 'zod';
import {
  Currency,
  ProjectPathway,
  ProjectSector,
} from '../../../shared/contracts/index.ts';

export const createProjectDto = z
  .object({
    name: z.string().trim().min(3, 'Le nom du projet doit contenir au moins 3 caractères.').max(140),
    pathway: z.nativeEnum(ProjectPathway),
    sector: z.nativeEnum(ProjectSector),
    description: z
      .string()
      .trim()
      .min(15, 'Veuillez décrire votre projet (au moins 15 caractères).')
      .max(2000),
    location: z.string().trim().min(2, 'Veuillez indiquer la localisation (ville/commune).').max(120),
    targetAudience: z
      .string()
      .trim()
      .min(3, 'Veuillez préciser la clientèle cible.')
      .max(300),
    currency: z.nativeEnum(Currency).default(Currency.USD),
    totalProjectCost: z.coerce
      .number()
      .positive('Le coût total du projet doit être supérieur à 0.'),
    availableCapital: z.coerce
      .number()
      .min(0, 'Le capital disponible ne peut pas être négatif.'),
    projectedMonthlyRevenue: z.coerce
      .number()
      .min(0, 'Les revenus prévisionnels ne peuvent pas être négatifs.'),
    projectedMonthlyExpenses: z.coerce
      .number()
      .min(0, 'Les dépenses prévisionnelles ne peuvent pas être négatives.'),
    documents: z
      .array(
        z.object({
          title: z.string().trim().min(2).max(120),
          documentType: z.enum(['QUOTE', 'BUSINESS_PLAN', 'ID_PROOF', 'ACTIVITY_PHOTO', 'OTHER']),
          fileName: z.string().trim().min(1).max(200),
          mimeType: z.string().trim().min(3).max(100),
        })
      )
      .optional(),
  })
  .refine(
    (data) => {
      if (data.pathway === ProjectPathway.WITHOUT_CAPITAL) {
        return data.availableCapital === 0;
      }
      return data.availableCapital <= data.totalProjectCost;
    },
    {
      message:
        'Le capital personnel disponible doit être cohérent avec le parcours choisi et ne peut pas dépasser le coût total du projet.',
      path: ['availableCapital'],
    }
  );

export const updateProjectDto = z.object({
  name: z.string().trim().min(3).max(140).optional(),
  sector: z.nativeEnum(ProjectSector).optional(),
  description: z.string().trim().min(15).max(2000).optional(),
  location: z.string().trim().min(2).max(120).optional(),
  targetAudience: z.string().trim().min(3).max(300).optional(),
  currency: z.nativeEnum(Currency).optional(),
  totalProjectCost: z.coerce.number().positive().optional(),
  availableCapital: z.coerce.number().min(0).optional(),
  projectedMonthlyRevenue: z.coerce.number().min(0).optional(),
  projectedMonthlyExpenses: z.coerce.number().min(0).optional(),
});

export const projectAssistantDto = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Veuillez poser une question ou demander une analyse.')
    .max(1000),
});

export type CreateProjectDto = z.infer<typeof createProjectDto>;
export type UpdateProjectDto = z.infer<typeof updateProjectDto>;
export type ProjectAssistantDto = z.infer<typeof projectAssistantDto>;
