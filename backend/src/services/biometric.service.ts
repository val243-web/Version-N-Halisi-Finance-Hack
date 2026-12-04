import { env } from '../config/env.ts';
import { prisma } from '../repositories/prisma.ts';
import { AppError } from '../utils/errors.ts';
import { decryptSensitiveText, encryptSensitiveText } from '../utils/crypto.ts';
import { halisiApiService, type HalisiApiService } from './halisi.service.ts';

export class BiometricService {
  private readonly halisi: HalisiApiService;

  constructor(halisi: HalisiApiService = halisiApiService) {
    this.halisi = halisi;
  }

  public async getEnrollmentStatus(userId: string) {
    const ref = await prisma.biometricReference.findUnique({ where: { userId } });
    return {
      enrolled: Boolean(ref && ref.status === 'ENROLLED'),
      status: ref?.status ?? 'NOT_ENROLLED',
      identifier: ref?.halisiIdentifier ?? null,
      retentionExpiresAt: ref?.retentionExpiresAt.toISOString() ?? null,
      halisiConfigured: this.halisi.isConfigured(),
    };
  }

  public async enrollUserFace(params: {
    userId: string;
    consentAccepted: boolean;
    imageBase64Jpeg: string;
  }) {
    if (!params.consentAccepted) {
      throw new AppError(
        'Le consentement biométrique explicite est obligatoire avant la capture.',
        400,
        'CONSENT_REQUIRED'
      );
    }

    const result = await this.halisi.enrollBiometric(params.imageBase64Jpeg);
    const encryptedSignature = encryptSensitiveText(result.signature);
    const retentionExpiresAt = new Date(
      Date.now() + env.biometricRetentionDays * 24 * 60 * 60 * 1000
    );

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: params.userId },
        data: { biometricConsent: true, biometricConsentAt: new Date() },
      });

      await tx.biometricReference.upsert({
        where: { userId: params.userId },
        create: {
          userId: params.userId,
          halisiIdentifier: result.identifier,
          encryptedSignature,
          status: 'ENROLLED',
          requestId: result.requestId ?? null,
          retentionExpiresAt,
        },
        update: {
          halisiIdentifier: result.identifier,
          encryptedSignature,
          status: 'ENROLLED',
          requestId: result.requestId ?? null,
          retentionExpiresAt,
        },
      });

      await tx.notification.create({
        data: {
          userId: params.userId,
          type: 'IDENTITY',
          title: 'Inscription biométrique enregistrée',
          message:
            'Votre référence biométrique HALISI a été enregistrée de manière sécurisée.',
        },
      });

      await tx.auditLog.create({
        data: {
          userId: params.userId,
          action: 'BIOMETRIC_ENROLLED',
          entityType: 'biometric_reference',
          entityId: params.userId,
          // Never log signature or biometric image
          metadataJson: {
            halisiStatus: result.status,
            requestId: result.requestId ?? null,
          },
        },
      });
    });

    return {
      status: result.status,
      identifier: result.identifier,
      enrolled: true,
      retentionExpiresAt: retentionExpiresAt.toISOString(),
    };
  }

  public async verifyUserFace(params: { userId: string; imageBase64Jpeg: string }) {
    const ref = await prisma.biometricReference.findUnique({
      where: { userId: params.userId },
    });

    if (!ref || ref.status !== 'ENROLLED') {
      throw new AppError(
        "Aucune inscription biométrique trouvée. Veuillez d'abord enregistrer votre visage.",
        400,
        'BIOMETRIC_NOT_ENROLLED'
      );
    }

    if (ref.retentionExpiresAt.getTime() < Date.now()) {
      throw new AppError(
        'Vos données biométriques ont expiré selon la politique de conservation. Veuillez renouveler votre inscription.',
        400,
        'BIOMETRIC_EXPIRED'
      );
    }

    const signature = decryptSensitiveText(ref.encryptedSignature);

    let verification;
    try {
      verification = await this.halisi.verifyBiometric({
        imageBase64Jpeg: params.imageBase64Jpeg,
        identifier: ref.halisiIdentifier,
        signature,
      });
    } catch (err) {
      await prisma.biometricVerificationAttempt.create({
        data: {
          userId: params.userId,
          matched: false,
          httpStatus: err instanceof AppError ? err.statusCode : 500,
          errorCode: err instanceof AppError ? err.code : 'UNKNOWN',
          requestId: err instanceof AppError ? (err.requestId ?? null) : null,
          expiresAt: new Date(),
        },
      });
      throw err;
    }

    const attempt = await prisma.biometricVerificationAttempt.create({
      data: {
        userId: params.userId,
        matched: verification.match === true,
        httpStatus: 200,
        requestId: verification.requestId ?? null,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: params.userId,
        action: verification.match ? 'BIOMETRIC_MATCHED' : 'BIOMETRIC_MISMATCH',
        entityType: 'biometric_verification_attempt',
        entityId: attempt.id,
        metadataJson: {
          matched: verification.match === true,
          requestId: verification.requestId ?? null,
        },
      },
    });

    return {
      verificationId: attempt.id,
      match: verification.match === true,
      message:
        verification.match === true
          ? 'Identité biométrique confirmée. Vous pouvez poursuivre votre demande de crédit.'
          : 'La vérification faciale ne correspond pas. Veuillez reprendre une photo nette de face.',
    };
  }

  public async deleteBiometricData(userId: string) {
    await prisma.$transaction(async (tx) => {
      await tx.biometricReference.deleteMany({ where: { userId } });
      await tx.user.update({
        where: { id: userId },
        data: { biometricConsent: false, biometricConsentAt: null },
      });
      await tx.auditLog.create({
        data: {
          userId,
          action: 'BIOMETRIC_DATA_DELETED',
          entityType: 'user',
          entityId: userId,
          metadataJson: {},
        },
      });
    });
    return { deleted: true };
  }
}

export const biometricService = new BiometricService();
