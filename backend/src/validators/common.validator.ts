import { z } from 'zod';

const phoneRegex = /^\+?[0-9]{8,15}$/;

export const registerDto = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    phone: z.string().trim().regex(phoneRegex, 'Numéro de téléphone invalide.'),
    email: z.string().trim().email('Adresse e-mail invalide.').optional().or(z.literal('')),
    password: z.string().min(8, 'Mot de passe de 8 caractères minimum.').max(128),
    confirmPassword: z.string().min(8),
    preferredCurrency: z.enum(['USD', 'CDF']).default('USD'),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Les mots de passe ne correspondent pas.',
    path: ['confirmPassword'],
  });

export const loginDto = z.object({
  phone: z.string().trim().regex(phoneRegex, 'Numéro de téléphone invalide.'),
  password: z.string().min(1, 'Veuillez saisir votre mot de passe.'),
});

export const verifyOtpDto = z.object({
  phone: z.string().trim().regex(phoneRegex),
  code: z.string().trim().regex(/^[0-9]{6}$/, 'Code OTP à 6 chiffres requis.'),
  purpose: z.enum(['REGISTER', 'RECOVER']).default('REGISTER'),
});

export const refreshTokenDto = z.object({
  refreshToken: z.string().min(10),
});

export const createProjectDto = z
  .object({
    name: z.string().trim().min(3).max(140),
    pathway: z.enum(['WITH_EXISTING_CAPITAL', 'WITHOUT_CAPITAL']),
    sector: z.enum([
      'COMMERCE',
      'AGRICULTURE',
      'ARTISANAT',
      'SERVICES',
      'RESTAURATION',
      'TECHNOLOGIE',
      'AUTRE',
    ]),
    description: z.string().trim().min(15).max(2000),
    location: z.string().trim().min(2).max(120),
    targetAudience: z.string().trim().min(3).max(300),
    currency: z.enum(['USD', 'CDF']).default('USD'),
    totalProjectCost: z.coerce.number().finite().positive(),
    availableCapital: z.coerce.number().finite().min(0),
    projectedMonthlyRevenue: z.coerce.number().finite().min(0),
    projectedMonthlyExpenses: z.coerce.number().finite().min(0),
  })
  .refine(
    (d) => (d.pathway === 'WITHOUT_CAPITAL' ? d.availableCapital === 0 : d.availableCapital <= d.totalProjectCost),
    {
      message: 'Le capital disponible est incohérent avec le coût total ou le parcours.',
      path: ['availableCapital'],
    }
  );

export const requestRecoveryDto = z.object({
  phone: z.string().trim().regex(phoneRegex, 'Numéro de téléphone invalide.'),
});

export const resetPasswordDto = z.object({
  phone: z.string().trim().regex(phoneRegex, 'Numéro de téléphone invalide.'),
  code: z.string().trim().regex(/^[0-9]{6}$/, 'Code OTP à 6 chiffres requis.'),
  newPassword: z.string().min(8, 'Mot de passe de 8 caractères minimum.').max(128),
});

export const updateProfileDto = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email('Adresse e-mail invalide.').optional().or(z.literal('')),
  preferredCurrency: z.enum(['USD', 'CDF']).optional(),
});

export const initiateRepaymentDto = z.object({
  amount: z.coerce.number().finite().positive('Le montant doit être positif.').optional(),
});

