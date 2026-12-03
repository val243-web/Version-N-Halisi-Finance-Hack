import { z } from 'zod';
import { IdentityVerificationStatus } from '../../../shared/contracts/index.ts';

export const startIdentityVerificationDto = z.object({
  selfieProvided: z.boolean().default(false),
  documentType: z.enum(['NATIONAL_ID', 'PASSPORT', 'ELECTOR_CARD']).default('NATIONAL_ID'),
});

export const halisiWebhookDto = z.object({
  externalReference: z.string().min(3),
  status: z.enum([
    IdentityVerificationStatus.VERIFIED,
    IdentityVerificationStatus.FAILED,
    IdentityVerificationStatus.PENDING,
  ]),
  failureReason: z.string().max(300).optional(),
});

export type StartIdentityVerificationDto = z.infer<typeof startIdentityVerificationDto>;
export type HalisiWebhookDto = z.infer<typeof halisiWebhookDto>;
