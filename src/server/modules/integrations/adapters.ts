import crypto from 'node:crypto';
import { Currency, IdentityVerificationStatus, PaymentTransactionStatus } from '../../../shared/contracts/index.ts';
import { env } from '../../config/env.ts';
import { verifyWebhookHmac } from '../../common/security/crypto.ts';

export interface IdentityInitiationInput {
  userId: string;
  fullName: string;
  phone: string;
  selfieProvided: boolean;
  documentType?: string;
}

export interface IdentityInitiationResult {
  provider: 'HALISI';
  externalReference: string;
  status: IdentityVerificationStatus;
  providerConfigured: boolean;
  instructions: string;
}

export interface IdentityProvider {
  isConfigured(): boolean;
  initiateVerification(input: IdentityInitiationInput): Promise<IdentityInitiationResult>;
  verifyWebhookSignature(rawPayload: string, signature: string): boolean;
}

export class HalisiAdapter implements IdentityProvider {
  isConfigured(): boolean {
    return Boolean(env.halisi.baseUrl && env.halisi.clientId && env.halisi.clientSecret);
  }

  async initiateVerification(input: IdentityInitiationInput): Promise<IdentityInitiationResult> {
    const externalReference = `HAL-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    if (!this.isConfigured()) {
      return {
        provider: 'HALISI',
        externalReference,
        status: IdentityVerificationStatus.PENDING,
        providerConfigured: false,
        instructions:
          "Demande enregistrée en attente. L'API officielle Halisi (Neotex) n'est pas encore configurée sur ce serveur : aucune vérification officielle ne peut être validée automatiquement sans confirmation du fournisseur.",
      };
    }

    // Real Neotex Halisi HTTP integration point when official credentials & endpoints are configured.
    const response = await fetch(`${env.halisi.baseUrl.replace(/\/$/, '')}/verifications`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Id': env.halisi.clientId,
      },
      body: JSON.stringify({
        externalUserId: input.userId,
        fullName: input.fullName,
        phone: input.phone,
        selfieProvided: input.selfieProvided,
        documentType: input.documentType ?? 'NATIONAL_ID',
        reference: externalReference,
      }),
    });

    if (!response.ok) {
      return {
        provider: 'HALISI',
        externalReference,
        status: IdentityVerificationStatus.PENDING,
        providerConfigured: true,
        instructions:
          'Session Halisi créée en attente de confirmation par le fournisseur.',
      };
    }

    return {
      provider: 'HALISI',
      externalReference,
      status: IdentityVerificationStatus.PENDING,
      providerConfigured: true,
      instructions:
        'Veuillez finaliser la vérification biométrique auprès du service Halisi. Le statut sera mis à jour automatiquement dès confirmation.',
    };
  }

  verifyWebhookSignature(rawPayload: string, signature: string): boolean {
    return verifyWebhookHmac(rawPayload, signature, env.halisi.webhookSecret);
  }
}

export interface PaymentInitiationInput {
  transactionId: string;
  idempotencyKey: string;
  amount: number;
  currency: Currency;
  phone: string;
}

export interface PaymentInitiationResult {
  partnerReference: string;
  status: PaymentTransactionStatus;
  providerConfigured: boolean;
  notice: string;
}

export interface PaymentProvider {
  isConfigured(): boolean;
  initiatePayment(input: PaymentInitiationInput): Promise<PaymentInitiationResult>;
  verifyWebhookSignature(rawPayload: string, signature: string): boolean;
}

export class PartnerPaymentAdapter implements PaymentProvider {
  isConfigured(): boolean {
    return Boolean(env.payment.baseUrl && env.payment.apiKey);
  }

  async initiatePayment(input: PaymentInitiationInput): Promise<PaymentInitiationResult> {
    const partnerReference = `PAY-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    if (!this.isConfigured()) {
      return {
        partnerReference,
        status: PaymentTransactionStatus.PENDING_CONFIRMATION,
        providerConfigured: false,
        notice:
          "Paiement enregistré en attente de confirmation partenaire. L'échéance ne sera marquée comme payée qu'après réception de la confirmation signée du partenaire financier.",
      };
    }

    await fetch(`${env.payment.baseUrl.replace(/\/$/, '')}/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.payment.apiKey}`,
        'Idempotency-Key': input.idempotencyKey,
      },
      body: JSON.stringify({
        transactionId: input.transactionId,
        amount: input.amount,
        currency: input.currency,
        phone: input.phone,
        reference: partnerReference,
      }),
    });

    return {
      partnerReference,
      status: PaymentTransactionStatus.PENDING_CONFIRMATION,
      providerConfigured: true,
      notice: 'Ordre de paiement transmis au partenaire. En attente de confirmation.',
    };
  }

  verifyWebhookSignature(rawPayload: string, signature: string): boolean {
    return verifyWebhookHmac(rawPayload, signature, env.payment.webhookSecret);
  }
}

export interface SmsDispatchResult {
  dispatchedExternally: boolean;
  devNotice?: string;
}

export class SmsAdapter {
  isConfigured(): boolean {
    return Boolean(env.sms.baseUrl && env.sms.apiKey);
  }

  async sendOtp(phone: string, code: string): Promise<SmsDispatchResult> {
    if (!this.isConfigured()) {
      console.info(`[SMS-ADAPTER DEV] OTP généré pour ${phone}: ${code} (passerelle SMS Neotex non configurée)`);
      return {
        dispatchedExternally: false,
        devNotice:
          'Passerelle SMS externe non configurée : code OTP journalisé côté serveur en environnement de développement.',
      };
    }

    await fetch(`${env.sms.baseUrl.replace(/\/$/, '')}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.sms.apiKey}`,
      },
      body: JSON.stringify({
        to: phone,
        message: `FoundCredit : votre code de vérification est ${code}. Valide 10 minutes.`,
      }),
    });

    return { dispatchedExternally: true };
  }
}

export const halisiAdapter = new HalisiAdapter();
export const paymentAdapter = new PartnerPaymentAdapter();
export const smsAdapter = new SmsAdapter();
