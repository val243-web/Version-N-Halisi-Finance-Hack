import { z } from 'zod';
import { PaymentTransactionStatus } from '../../../shared/contracts/index.ts';

export const initiateRepaymentDto = z.object({
  amount: z.coerce.number().positive('Le montant du paiement doit être positif.').optional(),
});

export const partnerDecisionWebhookDto = z.object({
  creditRequestId: z.string().uuid(),
  approved: z.boolean(),
  partnerName: z.string().trim().min(2).max(120),
  principalAmount: z.coerce.number().positive(),
  interestRatePercent: z.coerce.number().min(0).max(100),
  partnerFeesAmount: z.coerce.number().min(0),
  durationMonths: z.coerce.number().int().min(1).max(36),
});

export const paymentWebhookDto = z.object({
  transactionId: z.string().uuid(),
  status: z.enum([
    PaymentTransactionStatus.CONFIRMED,
    PaymentTransactionStatus.FAILED,
  ]),
  partnerReference: z.string().min(2).optional(),
});

export type InitiateRepaymentDto = z.infer<typeof initiateRepaymentDto>;
export type PartnerDecisionWebhookDto = z.infer<typeof partnerDecisionWebhookDto>;
export type PaymentWebhookDto = z.infer<typeof paymentWebhookDto>;
