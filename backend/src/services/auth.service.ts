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

export async function registerUser(input: {
  fullName: string;
  phone: string;
  email?: string;
  password: string;
  preferredCurrency: 'USD' | 'CDF';
}) {
  const existingPhone = await prisma.user.findUnique({ where: { phone: input.phone } });
  if (existingPhone) {
    throw new ConflictError('Un compte existe déjà avec ce numéro de téléphone.');
  }

  const normalizedEmail = input.email?.trim() ? input.email.trim().toLowerCase() : null;
  if (normalizedEmail) {
    const existingEmail = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existingEmail) {
      throw new ConflictError('Cette adresse e-mail est déjà utilisée.');
    }
  }

  const otpCode = generateOtpCode();
  const user = await prisma.$transaction(async (tx) => {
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
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    await tx.notification.create({
      data: {
        userId: created.id,
        type: 'SYSTEM',
        title: 'Bienvenue sur FoundCredit',
        message:
          'Votre compte est prêt. Validez votre numéro et procédez à votre inscription biométrique HALISI.',
      },
    });

    return created;
  });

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
    devOtpPreview: process.env.NODE_ENV !== 'production' ? otpCode : undefined,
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
  if (otp.codeHash !== hashToken(input.code)) {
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

export async function requestAccountRecovery(phone: string) {
  const user = await prisma.user.findUnique({ where: { phone } });
  if (!user) {
    // Generic response to avoid phone enumeration
    return {
      sent: true,
      message: 'Si ce numéro est associé à un compte, un code de récupération a été envoyé.',
    };
  }

  const otpCode = generateOtpCode();
  await prisma.otpCode.create({
    data: {
      userId: user.id,
      phone: user.phone,
      codeHash: hashToken(otpCode),
      purpose: 'RECOVER',
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    },
  });

  return {
    sent: true,
    message: 'Un code de récupération à 6 chiffres a été généré.',
    devOtpPreview: process.env.NODE_ENV !== 'production' ? otpCode : undefined,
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
  if (otp.codeHash !== hashToken(input.code)) {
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
        : null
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

