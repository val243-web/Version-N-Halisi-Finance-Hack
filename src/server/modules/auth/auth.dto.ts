import { z } from 'zod';
import { Currency } from '../../../shared/contracts/index.ts';

const phoneRegex = /^\+?[0-9]{8,15}$/;

export const registerDto = z
  .object({
    fullName: z.string().trim().min(2, 'Le nom complet doit contenir au moins 2 caractères.').max(120),
    phone: z
      .string()
      .trim()
      .regex(phoneRegex, 'Numéro de téléphone invalide (8 à 15 chiffres, ex: +243990000000).'),
    email: z
      .string()
      .trim()
      .email('Adresse e-mail invalide.')
      .optional()
      .or(z.literal('')),
    password: z
      .string()
      .min(8, 'Le mot de passe doit contenir au moins 8 caractères.')
      .max(128),
    confirmPassword: z.string().min(8, 'Veuillez confirmer votre mot de passe.'),
    preferredCurrency: z.nativeEnum(Currency).optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Les mots de passe ne correspondent pas.',
    path: ['confirmPassword'],
  });

export const loginDto = z.object({
  phone: z.string().trim().regex(phoneRegex, 'Numéro de téléphone invalide.'),
  password: z.string().min(1, 'Veuillez saisir votre mot de passe.'),
});

export const verifyOtpDto = z.object({
  phone: z.string().trim().regex(phoneRegex, 'Numéro de téléphone invalide.'),
  code: z.string().trim().regex(/^[0-9]{6}$/, 'Le code OTP doit contenir 6 chiffres.'),
  purpose: z.enum(['REGISTER', 'RECOVER']).default('REGISTER'),
});

export const refreshDto = z.object({
  refreshToken: z.string().min(10, 'Refresh token manquant.'),
});

export const requestRecoveryDto = z.object({
  phone: z.string().trim().regex(phoneRegex, 'Numéro de téléphone invalide.'),
});

export const resetPasswordDto = z
  .object({
    phone: z.string().trim().regex(phoneRegex, 'Numéro de téléphone invalide.'),
    code: z.string().trim().regex(/^[0-9]{6}$/, 'Le code OTP doit contenir 6 chiffres.'),
    newPassword: z.string().min(8, 'Le nouveau mot de passe doit contenir au moins 8 caractères.'),
    confirmPassword: z.string().min(8),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Les mots de passe ne correspondent pas.',
    path: ['confirmPassword'],
  });

export type RegisterDto = z.infer<typeof registerDto>;
export type LoginDto = z.infer<typeof loginDto>;
export type VerifyOtpDto = z.infer<typeof verifyOtpDto>;
export type RefreshDto = z.infer<typeof refreshDto>;
export type RequestRecoveryDto = z.infer<typeof requestRecoveryDto>;
export type ResetPasswordDto = z.infer<typeof resetPasswordDto>;
