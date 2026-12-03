import { PrismaClient } from '@prisma/client';

declare global {
  var _foundcreditPrisma: PrismaClient | undefined;
}

export const prisma: PrismaClient =
  globalThis._foundcreditPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalThis._foundcreditPrisma = prisma;
}
