// Postgres on AWS RDS. Each operation is one JSONB document, updated inside a
// row-locked transaction, so every serverless instance sees the same state.
// Without DATABASE_HOST/DATABASE_URL the app keeps state in memory (local dev).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';

const g = globalThis as unknown as { __vosPool?: Pool; __vosReady?: Promise<void> };

export const dbOn = () => Boolean(process.env.DATABASE_URL || process.env.DATABASE_HOST);

function ca() {
  try { return readFileSync(path.join(process.cwd(), 'lib/rds-ca.pem'), 'utf8'); } catch { return undefined; }
}

export function pool(): Pool {
  if (g.__vosPool) return g.__vosPool;
  const ssl = { ca: ca(), rejectUnauthorized: true };
  g.__vosPool = process.env.DATABASE_URL
    ? new Pool({ connectionString: process.env.DATABASE_URL, ssl, max: 3 })
    : new Pool({
        host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT || 5432),
        user: process.env.DATABASE_USER || 'voiceos', password: process.env.DATABASE_PASSWORD,
        database: process.env.DATABASE_NAME || 'voiceos', ssl, max: 3, idleTimeoutMillis: 10_000,
      });
  return g.__vosPool;
}

export function ready() {
  return (g.__vosReady ??= pool().query(`
    create table if not exists ops (
      code text primary key,
      created_at bigint not null,
      data jsonb not null,
      updated_at timestamptz not null default now()
    );
    create index if not exists ops_created on ops (created_at desc);
  `).then(() => undefined).catch((e) => { g.__vosReady = undefined; throw e; }));
}
