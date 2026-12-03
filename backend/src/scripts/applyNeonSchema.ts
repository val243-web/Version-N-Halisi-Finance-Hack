import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool, neonConfig } from '@neondatabase/serverless';
import ws from 'ws';

const EXPECTED_TABLES = [
  'users',
  'otp_codes',
  'refresh_tokens',
  'biometric_references',
  'biometric_verification_attempts',
  'projects',
  'project_financials',
  'project_documents',
  'credit_requests',
  'halisi_risk_assessments',
  'credits',
  'repayment_schedules',
  'payment_transactions',
  'notifications',
  'audit_logs',
];

async function ensureMigrationsTable(pool: Pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
      "id" VARCHAR(36) NOT NULL,
      "checksum" VARCHAR(64) NOT NULL,
      "finished_at" TIMESTAMPTZ,
      "migration_name" VARCHAR(255) NOT NULL,
      "logs" TEXT,
      "rolled_back_at" TIMESTAMPTZ,
      "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
      "applied_steps_count" INTEGER NOT NULL DEFAULT 0,
      CONSTRAINT "_prisma_migrations_pkey" PRIMARY KEY ("id")
    );
  `);
}

async function getExistingTables(pool: Pool): Promise<Set<string>> {
  const res = await pool.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public';`
  );
  return new Set(res.rows.map((r) => r.table_name));
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    console.error('Erreur : DATABASE_URL manquant dans backend/.env');
    process.exit(1);
  }

  neonConfig.webSocketConstructor = ws;
  const pool = new Pool({ connectionString: databaseUrl });

  try {
    await pool.query('SELECT 1;');
    await ensureMigrationsTable(pool);

    const appliedRes = await pool.query<{ migration_name: string }>(
      `SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;`
    );
    const applied = new Set(appliedRes.rows.map((r) => r.migration_name));

    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const migrationsDir = path.resolve(currentDir, '../../prisma/migrations');
    const migrationNames = fs
      .readdirSync(migrationsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();

    let existingTables = await getExistingTables(pool);

    for (const migrationName of migrationNames) {
      if (applied.has(migrationName)) {
        continue;
      }

      const migrationPath = path.join(migrationsDir, migrationName, 'migration.sql');
      if (!fs.existsSync(migrationPath)) {
        continue;
      }

      const sql = fs.readFileSync(migrationPath, 'utf8');
      const checksum = crypto.createHash('sha256').update(sql).digest('hex');

      // If 0001_init tables already exist on Neon (created manually or before _prisma_migrations), baseline it
      if (
        migrationName === '0001_init' &&
        EXPECTED_TABLES.every((table) => existingTables.has(table))
      ) {
        await pool.query(
          `INSERT INTO "_prisma_migrations" ("id", "checksum", "finished_at", "migration_name", "applied_steps_count")
           VALUES ($1, $2, now(), $3, 1);`,
          [crypto.randomUUID(), checksum, migrationName]
        );
        console.log(`Migration ${migrationName} déjà présente sur Neon : enregistrée dans _prisma_migrations.`);
        continue;
      }

      await pool.query(sql);
      await pool.query(
        `INSERT INTO "_prisma_migrations" ("id", "checksum", "finished_at", "migration_name", "applied_steps_count")
         VALUES ($1, $2, now(), $3, 1);`,
        [crypto.randomUUID(), checksum, migrationName]
      );
      console.log(`Migration ${migrationName} appliquée avec succès sur Neon via WebSocket (port 443).`);
      existingTables = await getExistingTables(pool);
    }

    existingTables = await getExistingTables(pool);
    const missingTables = EXPECTED_TABLES.filter((table) => !existingTables.has(table));
    if (missingTables.length > 0) {
      throw new Error(`Tables manquantes sur Neon : ${missingTables.join(', ')}`);
    }

    console.log(
      `Base de données Neon prête (${EXPECTED_TABLES.length}/${EXPECTED_TABLES.length} tables vérifiées via WebSocket port 443).`
    );
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Échec de l’application du schéma Neon :', err instanceof Error ? err.message : err);
  process.exit(1);
});
