import 'dotenv/config';
import { neonConfig } from '@neondatabase/serverless';
import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaClient } from '@prisma/client';
import ws from 'ws';

declare global {
  var _foundcreditPrisma: PrismaClient | undefined;
}

function createPrismaClient(): PrismaClient {
  const databaseUrl = (process.env.DATABASE_URL ?? '').trim();
  const log: Array<'warn' | 'error'> =
    process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'];

  if (databaseUrl.includes('.neon.tech')) {
    neonConfig.webSocketConstructor = ws;
    const adapter = new PrismaNeon({ connectionString: databaseUrl });
    return new PrismaClient({ adapter, log });
  }

  return new PrismaClient({ log });
}

export const prisma: PrismaClient = globalThis._foundcreditPrisma ?? createPrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalThis._foundcreditPrisma = prisma;
}
