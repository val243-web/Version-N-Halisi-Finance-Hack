import type { NextFunction, Request, Response } from 'express';
import { UnauthorizedError } from '../utils/errors.ts';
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
