import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool, neonConfig } from '@neondatabase/serverless';
import ws from 'ws';

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    console.error('Erreur : DATABASE_URL manquant dans backend/.env');
    process.exit(1);
  }

  neonConfig.webSocketConstructor = ws;
  const pool = new Pool({ connectionString: databaseUrl });

  try {
    const check = await pool.query<{ exists: string | null }>(
      "SELECT to_regclass('public.users') AS exists;"
    );

    if (check.rows[0]?.exists) {
      console.log('Les tables FoundCredit existent déjà dans Neon.');
      return;
    }

    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const migrationPath = path.resolve(
      currentDir,
      '../../prisma/migrations/0001_init/migration.sql'
    );
    const sql = fs.readFileSync(migrationPath, 'utf8');

    await pool.query(sql);
    console.log('Migration 0001_init appliquée avec succès sur Neon via WebSocket (port 443).');
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Échec de l’application du schéma Neon :', err instanceof Error ? err.message : err);
  process.exit(1);
});
