import { z } from 'zod';
import { Currency } from '../../../shared/contracts/index.ts';

export const updateProfileDto = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email('Adresse e-mail invalide.').nullable().optional(),
  preferredCurrency: z.nativeEnum(Currency).optional(),
});

export type UpdateProfileDto = z.infer<typeof updateProfileDto>;
