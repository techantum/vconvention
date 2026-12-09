import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { getServerEnv } from "@/config/env";
import { databaseSslFor } from "@/lib/db/ssl";
import { sanitizeErrorMessage } from "@/lib/utils/redact";
import * as schema from "@/lib/db/schema";

const globalForDb = globalThis as unknown as {
  vconventionPool?: Pool;
  vconventionPoolUrl?: string;
};

function createPool(databaseUrl: string) {
  const isProd = process.env.NODE_ENV === "production";
  const pool = new Pool({
    connectionString: databaseUrl,
    max: isProd ? 5 : 2,
    connectionTimeoutMillis: 15_000,
    idleTimeoutMillis: isProd ? 10_000 : 5_000,
    allowExitOnIdle: true,
    ssl: databaseSslFor(databaseUrl),
  });

  pool.on("error", (error) => {
    console.error(`Database pool error: ${sanitizeErrorMessage(error)}`);
  });

  return pool;
}

function getPool() {
  const { DATABASE_URL } = getServerEnv();
  if (globalForDb.vconventionPool && globalForDb.vconventionPoolUrl === DATABASE_URL) {
    return globalForDb.vconventionPool;
  }

  const previous = globalForDb.vconventionPool;
  if (previous) {
    void previous.end().catch(() => undefined);
  }

  const pool = createPool(DATABASE_URL);
  globalForDb.vconventionPool = pool;
  globalForDb.vconventionPoolUrl = DATABASE_URL;
  return pool;
}

export const pool = getPool();

export const db = drizzle(pool, { schema });

export async function closePool() {
  await pool.end();
  if (globalForDb.vconventionPool === pool) {
    globalForDb.vconventionPool = undefined;
    globalForDb.vconventionPoolUrl = undefined;
  }
}
