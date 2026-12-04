import crypto from 'node:crypto';
import { prisma } from '../repositories/prisma.ts';
import {
  AppError,
  ConflictError,
  NotFoundError,
  UnauthorizedError,
} from '../utils/errors.ts';
import {
  generateOtpCode,
  hashPassword,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
} from '../utils/crypto.ts';
import { mailService, type MailService } from './mail.service.ts';

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;

export async function issueTokenPair(userId: string, phone: string) {
  const tokenId = crypto.randomUUID();
  const refreshToken = signRefreshToken(userId, tokenId);
  const accessToken = signAccessToken(userId, phone);

  await prisma.refreshToken.create({
    data: {
      id: tokenId,
      userId,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  });

  return { accessToken, refreshToken };
}

export async function registerUser(
  input: {
    fullName: string;
    phone: string;
    email: string;
    password: string;
    preferredCurrency: 'USD' | 'CDF';
  },
  mailer: MailService = mailService
) {
  const existingPhone = await prisma.user.findUnique({ where: { phone: input.phone } });
  if (existingPhone) {
    throw new ConflictError('Un compte existe déjà avec ce numéro de téléphone.');
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const existingEmail = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existingEmail) {
    throw new ConflictError('Cette adresse e-mail est déjà utilisée.');
  }

  const otpCode = generateOtpCode();
  const user = await prisma.$transaction(
    async (tx) => {
      const created = await tx.user.create({
        data: {
          fullName: input.fullName.trim(),
          phone: input.phone,
          email: normalizedEmail,
          passwordHash: hashPassword(input.password),
          preferredCurrency: input.preferredCurrency,
        },
      });

      await tx.otpCode.create({
        data: {
          userId: created.id,
          phone: created.phone,
          codeHash: hashToken(otpCode),
          purpose: 'REGISTER',
          attempts: 0,
          expiresAt: new Date(Date.now() + OTP_TTL_MS),
        },
      });

      await tx.notification.create({
        data: {
          userId: created.id,
          type: 'SYSTEM',
          title: 'Bienvenue sur FoundCredit',
          message:
            'Votre compte est prêt. Validez votre code reçu par e-mail puis procédez à votre inscription biométrique HALISI.',
        },
      });

      // Si l'envoi Resend échoue, la transaction est annulée : aucun OTP non envoyé n'est persisté.
      await mailer.sendOtpEmail({ to: normalizedEmail, code: otpCode });

      return created;
    },
    { timeout: 15000 }
  );

  const tokens = await issueTokenPair(user.id, user.phone);
  return {
    user: {
      id: user.id,
      fullName: user.fullName,
      phone: user.phone,
      email: user.email,
      preferredCurrency: user.preferredCurrency,
      phoneVerified: user.phoneVerified,
      biometricConsent: user.biometricConsent,
      biometricStatus: 'NOT_ENROLLED' as const,
      createdAt: user.createdAt.toISOString(),
    },
    ...tokens,
    message: "Un code à 6 chiffres vient d'être envoyé à votre adresse e-mail.",
  };
}

export async function loginUser(input: { phone: string; password: string }) {
  const user = await prisma.user.findUnique({
    where: { phone: input.phone },
    include: { biometricReference: true },
  });

  if (!user || !verifyPassword(input.password, user.passwordHash)) {
    throw new UnauthorizedError('Numéro de téléphone ou mot de passe incorrect.');
  }

  const tokens = await issueTokenPair(user.id, user.phone);
  return {
    user: {
      id: user.id,
      fullName: user.fullName,
      phone: user.phone,
      email: user.email,
      preferredCurrency: user.preferredCurrency,
      phoneVerified: user.phoneVerified,
      biometricConsent: user.biometricConsent,
      biometricStatus: user.biometricReference?.status ?? 'NOT_ENROLLED',
      createdAt: user.createdAt.toISOString(),
    },
    ...tokens,
  };
}

export async function resendOtpCode(
  input: { phone: string; purpose: 'REGISTER' | 'RECOVER' },
  mailer: MailService = mailService
) {
  const user = await prisma.user.findUnique({ where: { phone: input.phone } });
  if (!user || !user.email) {
    throw new AppError(
      "Aucune adresse e-mail valide n'est associée à ce compte.",
      400,
      'EMAIL_REQUIRED'
    );
  }

  const latestOtp = await prisma.otpCode.findFirst({
    where: { userId: user.id, purpose: input.purpose, consumedAt: null },
    orderBy: { createdAt: 'desc' },
  });

  if (latestOtp && Date.now() - latestOtp.createdAt.getTime() < OTP_RESEND_COOLDOWN_MS) {
    const remainingSec = Math.ceil(
      (OTP_RESEND_COOLDOWN_MS - (Date.now() - latestOtp.createdAt.getTime())) / 1000
    );
    throw new AppError(
      `Veuillez patienter ${remainingSec} secondes avant de demander un nouveau code.`,
      429,
      'OTP_COOLDOWN'
    );
  }

  const otpCode = generateOtpCode();
  const recipientEmail = user.email;
  await prisma.$transaction(
    async (tx) => {
      await tx.otpCode.updateMany({
        where: { userId: user.id, purpose: input.purpose, consumedAt: null },
        data: { consumedAt: new Date() },
      });

      await tx.otpCode.create({
        data: {
          userId: user.id,
          phone: user.phone,
          codeHash: hashToken(otpCode),
          purpose: input.purpose,
          attempts: 0,
          expiresAt: new Date(Date.now() + OTP_TTL_MS),
        },
      });

      await mailer.sendOtpEmail({ to: recipientEmail, code: otpCode });
    },
    { timeout: 15000 }
  );

  return {
    sent: true,
    message: "Un code à 6 chiffres vient d'être envoyé à votre adresse e-mail.",
  };
}

export async function verifyOtp(input: {
  phone: string;
  code: string;
  purpose: 'REGISTER' | 'RECOVER';
}) {
  const user = await prisma.user.findUnique({ where: { phone: input.phone } });
  if (!user) throw new NotFoundError('Compte introuvable.');

  const otp = await prisma.otpCode.findFirst({
    where: { userId: user.id, purpose: input.purpose, consumedAt: null },
    orderBy: { createdAt: 'desc' },
  });

  if (!otp || otp.expiresAt.getTime() < Date.now()) {
    throw new AppError('Code OTP expiré ou introuvable.', 400, 'OTP_EXPIRED');
  }
  if (otp.attempts >= OTP_MAX_ATTEMPTS) {
    throw new AppError(
      'Nombre maximal de tentatives atteint (5). Veuillez demander un nouveau code.',
      429,
      'OTP_MAX_ATTEMPTS'
    );
  }
  if (otp.codeHash !== hashToken(input.code)) {
    await prisma.otpCode.update({
      where: { id: otp.id },
      data: { attempts: { increment: 1 } },
    });
    throw new AppError('Code OTP invalide.', 400, 'OTP_INVALID');
  }

  await prisma.$transaction(async (tx) => {
    await tx.otpCode.update({
      where: { id: otp.id },
      data: { consumedAt: new Date() },
    });
    if (input.purpose === 'REGISTER') {
      await tx.user.update({
        where: { id: user.id },
        data: { phoneVerified: true },
      });
    }
  });

  return { verified: true };
}

export async function rotateRefreshToken(refreshToken: string) {
  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw new UnauthorizedError('Refresh token invalide ou expiré.');
  }

  const stored = await prisma.refreshToken.findFirst({
    where: { id: payload.jti, tokenHash: hashToken(refreshToken) },
  });
  if (!stored) throw new UnauthorizedError('Session introuvable.');

  if (stored.revokedAt) {
    await prisma.refreshToken.updateMany({
      where: { userId: stored.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw new UnauthorizedError('Session révoquée par sécurité.');
  }

  if (stored.expiresAt.getTime() < Date.now()) {
    throw new UnauthorizedError('Session expirée.');
  }

  const user = await prisma.user.findUnique({
    where: { id: stored.userId },
    include: { biometricReference: true },
  });
  if (!user) throw new UnauthorizedError('Utilisateur introuvable.');

  const nextId = crypto.randomUUID();
  const nextRefresh = signRefreshToken(user.id, nextId);
  const nextAccess = signAccessToken(user.id, user.phone);

  await prisma.$transaction(async (tx) => {
    await tx.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date(), replacedByTokenId: nextId },
    });
    await tx.refreshToken.create({
      data: {
        id: nextId,
        userId: user.id,
        tokenHash: hashToken(nextRefresh),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });
  });

  return {
    accessToken: nextAccess,
    refreshToken: nextRefresh,
    user: {
      id: user.id,
      fullName: user.fullName,
      phone: user.phone,
      email: user.email,
      preferredCurrency: user.preferredCurrency,
      phoneVerified: user.phoneVerified,
      biometricConsent: user.biometricConsent,
      biometricStatus: user.biometricReference?.status ?? 'NOT_ENROLLED',
      createdAt: user.createdAt.toISOString(),
    },
  };
}

export async function logoutSession(refreshToken: string) {
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(refreshToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return { loggedOut: true };
}

export async function requestAccountRecovery(
  phone: string,
  mailer: MailService = mailService
) {
  const user = await prisma.user.findUnique({ where: { phone } });
  if (!user || !user.email) {
    return {
      sent: true,
      message:
        'Si ce numéro est associé à un compte vérifié, un code à 6 chiffres a été envoyé à votre adresse e-mail.',
    };
  }

  const otpCode = generateOtpCode();
  const recipientEmail = user.email;

  await prisma.$transaction(
    async (tx) => {
      await tx.otpCode.updateMany({
        where: { userId: user.id, purpose: 'RECOVER', consumedAt: null },
        data: { consumedAt: new Date() },
      });

      await tx.otpCode.create({
        data: {
          userId: user.id,
          phone: user.phone,
          codeHash: hashToken(otpCode),
          purpose: 'RECOVER',
          attempts: 0,
          expiresAt: new Date(Date.now() + OTP_TTL_MS),
        },
      });

      await mailer.sendOtpEmail({ to: recipientEmail, code: otpCode });
    },
    { timeout: 15000 }
  );

  return {
    sent: true,
    message: "Un code à 6 chiffres vient d'être envoyé à votre adresse e-mail.",
  };
}

export async function resetAccountPassword(input: {
  phone: string;
  code: string;
  newPassword: string;
}) {
  const user = await prisma.user.findUnique({ where: { phone: input.phone } });
  if (!user) throw new NotFoundError('Compte introuvable.');

  const otp = await prisma.otpCode.findFirst({
    where: { userId: user.id, purpose: 'RECOVER', consumedAt: null },
    orderBy: { createdAt: 'desc' },
  });

  if (!otp || otp.expiresAt.getTime() < Date.now()) {
    throw new AppError('Code OTP expiré ou introuvable.', 400, 'OTP_EXPIRED');
  }
  if (otp.attempts >= OTP_MAX_ATTEMPTS) {
    throw new AppError(
      'Nombre maximal de tentatives atteint (5). Veuillez demander un nouveau code.',
      429,
      'OTP_MAX_ATTEMPTS'
    );
  }
  if (otp.codeHash !== hashToken(input.code)) {
    await prisma.otpCode.update({
      where: { id: otp.id },
      data: { attempts: { increment: 1 } },
    });
    throw new AppError('Code OTP invalide.', 400, 'OTP_INVALID');
  }

  await prisma.$transaction(async (tx) => {
    await tx.otpCode.update({
      where: { id: otp.id },
      data: { consumedAt: new Date() },
    });
    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(input.newPassword) },
    });
    await tx.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });

  return { reset: true };
}

export async function getUserProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { biometricReference: true },
  });
  if (!user) throw new NotFoundError('Utilisateur introuvable.');

  return {
    id: user.id,
    fullName: user.fullName,
    phone: user.phone,
    email: user.email,
    preferredCurrency: user.preferredCurrency,
    phoneVerified: user.phoneVerified,
    biometricConsent: user.biometricConsent,
    biometricStatus: user.biometricReference?.status ?? 'NOT_ENROLLED',
    createdAt: user.createdAt.toISOString(),
  };
}

export async function updateUserProfile(
  userId: string,
  input: { fullName?: string; email?: string; preferredCurrency?: 'USD' | 'CDF' }
) {
  const normalizedEmail =
    input.email !== undefined
      ? input.email.trim()
        ? input.email.trim().toLowerCase()
        : undefined
      : undefined;

  if (normalizedEmail) {
    const conflict = await prisma.user.findFirst({
      where: { email: normalizedEmail, id: { not: userId } },
    });
    if (conflict) {
      throw new ConflictError('Cette adresse e-mail est déjà utilisée.');
    }
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      fullName: input.fullName?.trim(),
      email: normalizedEmail,
      preferredCurrency: input.preferredCurrency,
    },
    include: { biometricReference: true },
  });

  return {
    id: updated.id,
    fullName: updated.fullName,
    phone: updated.phone,
    email: updated.email,
    preferredCurrency: updated.preferredCurrency,
    phoneVerified: updated.phoneVerified,
    biometricConsent: updated.biometricConsent,
    biometricStatus: updated.biometricReference?.status ?? 'NOT_ENROLLED',
    createdAt: updated.createdAt.toISOString(),
  };
}

export async function changeUserPassword(
  userId: string,
  input: { currentPassword: string; newPassword: string }
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new NotFoundError('Utilisateur introuvable.');

  if (!verifyPassword(input.currentPassword, user.passwordHash)) {
    throw new AppError('Le mot de passe actuel est incorrect.', 400, 'INVALID_CURRENT_PASSWORD');
  }

  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: hashPassword(input.newPassword) },
  });

  return { changed: true };
}

