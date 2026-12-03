import { z } from 'zod';
import { HALISI_MAX_IMAGE_BASE64_CHARS } from '../constants/halisi.ts';

function isStandardJpegBase64(value: string): boolean {
  if (!value || value.length > HALISI_MAX_IMAGE_BASE64_CHARS) return false;
  if (/^data:/i.test(value) || /\s/.test(value)) return false;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return false;

  const sample = Buffer.from(value.slice(0, 12), 'base64');
  // JPEG magic bytes: FF D8 FF
  return sample.length >= 3 && sample[0] === 0xff && sample[1] === 0xd8 && sample[2] === 0xff;
}

export const jpegBase64Schema = z
  .string()
  .min(100, 'Image biométrique invalide ou vide.')
  .max(HALISI_MAX_IMAGE_BASE64_CHARS, "L'image dépasse la limite de 8 000 000 caractères.")
  .refine(isStandardJpegBase64, {
    message:
      'Format invalide : uniquement une image JPEG encodée en Base64 standard (sans préfixe data:image, ni PNG/HEIC, ni chemin de fichier).',
  });

export const biometricEnrollmentDto = z.object({
  consentAccepted: z.literal(true, {
    errorMap: () => ({
      message: 'Le consentement biométrique explicite est obligatoire avant la capture.',
    }),
  }),
  image: jpegBase64Schema,
});

export const biometricVerificationDto = z.object({
  image: jpegBase64Schema,
});

export type BiometricEnrollmentDto = z.infer<typeof biometricEnrollmentDto>;
export type BiometricVerificationDto = z.infer<typeof biometricVerificationDto>;
