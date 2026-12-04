import { z } from 'zod';

const rdcPhoneRegex = /^(?:\+243|0)[0-9]{9}$/;

export function normalizeRdcPhone(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (cleaned.startsWith('0') && cleaned.length === 10) {
    return `+243${cleaned.slice(1)}`;
  }
  return cleaned;
}

const rdcPhoneSchema = z
  .string()
  .trim()
  .transform((val) => val.replace(/\s+/g, ''))
  .refine((val) => rdcPhoneRegex.test(val), {
    message: 'Numéro de téléphone RDC invalide (+243XXXXXXXXX ou 0XXXXXXXXX).',
  })
  .transform(normalizeRdcPhone);

export const registerDto = z
  .object({
    fullName: z.string().trim().min(2, 'Nom complet requis (2 caractères min.).').max(120),
    phone: rdcPhoneSchema,
    email: z.string().trim().email('Adresse e-mail valide requise.'),
    password: z.string().min(8, 'Mot de passe de 8 caractères minimum.').max(128),
    confirmPassword: z.string().min(8, 'Confirmation requise.'),
    preferredCurrency: z.enum(['USD', 'CDF']).default('USD'),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Les mots de passe ne correspondent pas.',
    path: ['confirmPassword'],
  });

export const loginDto = z.object({
  phone: rdcPhoneSchema,
  password: z.string().min(1, 'Veuillez saisir votre mot de passe.'),
});

export const verifyOtpDto = z.object({
  phone: rdcPhoneSchema,
  code: z.string().trim().regex(/^[0-9]{6}$/, 'Code OTP à 6 chiffres requis.'),
  purpose: z.enum(['REGISTER', 'RECOVER']).default('REGISTER'),
});

export const resendOtpDto = z.object({
  phone: rdcPhoneSchema,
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
  phone: rdcPhoneSchema,
});

export const resetPasswordDto = z.object({
  phone: rdcPhoneSchema,
  code: z.string().trim().regex(/^[0-9]{6}$/, 'Code OTP à 6 chiffres requis.'),
  newPassword: z.string().min(8, 'Mot de passe de 8 caractères minimum.').max(128),
});

export const updateProfileDto = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email('Adresse e-mail invalide.').optional(),
  preferredCurrency: z.enum(['USD', 'CDF']).optional(),
});

export const initiateRepaymentDto = z.object({
  amount: z.coerce.number().finite().positive('Le montant doit être positif.').optional(),
});

export const changePasswordDto = z.object({
  currentPassword: z.string().min(1, 'Mot de passe actuel requis.'),
  newPassword: z.string().min(8, 'Nouveau mot de passe de 8 caractères minimum.').max(128),
});

export const updateProjectDto = z
  .object({
    name: z.string().trim().min(3).max(140).optional(),
    pathway: z.enum(['WITH_EXISTING_CAPITAL', 'WITHOUT_CAPITAL']).optional(),
    sector: z
      .enum([
        'COMMERCE',
        'AGRICULTURE',
        'ARTISANAT',
        'SERVICES',
        'RESTAURATION',
        'TECHNOLOGIE',
        'AUTRE',
      ])
      .optional(),
    description: z.string().trim().min(15).max(2000).optional(),
    location: z.string().trim().min(2).max(120).optional(),
    targetAudience: z.string().trim().min(3).max(300).optional(),
    currency: z.enum(['USD', 'CDF']).optional(),
    totalProjectCost: z.coerce.number().finite().positive().optional(),
    availableCapital: z.coerce.number().finite().min(0).optional(),
    projectedMonthlyRevenue: z.coerce.number().finite().min(0).optional(),
    projectedMonthlyExpenses: z.coerce.number().finite().min(0).optional(),
  })
  .refine(
    (d) =>
      d.totalProjectCost === undefined ||
      d.availableCapital === undefined ||
      d.availableCapital <= d.totalProjectCost,
    {
      message: 'Le capital disponible ne peut pas dépasser le coût total.',
      path: ['availableCapital'],
    }
  );

export const createProjectDocumentDto = z.object({
  title: z.string().trim().min(2, 'Titre requis (2 car. min.).').max(120),
  category: z.enum(['DEVIS', 'BUDGET', 'IDENTITE', 'AUTRE']).default('DEVIS'),
  fileUriOrNote: z.string().trim().min(3, 'Référence ou détail requis (3 car. min.).').max(500),
});

export const activatePartnerCreditDto = z.object({
  durationMonths: z.coerce
    .number()
    .int()
    .refine((n) => [3, 6, 12, 18, 24].includes(n), {
      message: 'Durée autorisée : 3, 6, 12, 18 ou 24 mois.',
    })
    .default(6),
  partnerName: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .default('Partenaire Microfinance Bukavu'),
});

