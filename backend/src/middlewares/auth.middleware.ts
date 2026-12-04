import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../repositories/prisma.ts';
import { AppError, UnauthorizedError } from '../utils/errors.ts';
import { verifyAccessToken } from '../utils/crypto.ts';

export interface AuthenticatedRequest extends Request {
  auth?: {
    userId: string;
    phone: string;
  };
}

export function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(new UnauthorizedError('Jeton d’authentification manquant.'));
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    next(new UnauthorizedError('Jeton d’authentification invalide.'));
    return;
  }

  try {
    const payload = verifyAccessToken(token);
    req.auth = {
      userId: payload.sub,
      phone: payload.phone,
    };
    next();
  } catch {
    next(new UnauthorizedError('Session expirée ou jeton invalide.'));
  }
}

export async function requireVerifiedAccount(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.auth?.userId) {
    next(new UnauthorizedError('Authentification requise.'));
    return;
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: req.auth.userId },
      select: { phoneVerified: true },
    });

    if (!user) {
      next(new UnauthorizedError('Compte introuvable.'));
      return;
    }

    if (!user.phoneVerified) {
      next(
        new AppError(
          "Veuillez d'abord valider le code à 6 chiffres envoyé à votre adresse e-mail avant de continuer.",
          403,
          'EMAIL_VERIFICATION_REQUIRED'
        )
      );
      return;
    }

    next();
  } catch (err) {
    next(err);
  }
}
