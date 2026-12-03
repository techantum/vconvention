import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { getServerEnv } from "@/config/env";
import { sanitizeErrorMessage } from "@/lib/utils/redact";
import * as schema from "@/lib/db/schema";

const globalForDb = globalThis as unknown as { vconventionPool?: Pool };

function createPool() {
  const { DATABASE_URL } = getServerEnv();
  const pool = new Pool({
    connectionString: DATABASE_URL,
    max: 10,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
  });

  pool.on("error", (error) => {
    console.error(`Database pool error: ${sanitizeErrorMessage(error)}`);
  });

  return pool;
}

export const pool = globalForDb.vconventionPool ?? createPool();

if (process.env.NODE_ENV !== "production") {
  globalForDb.vconventionPool = pool;
}

export const db = drizzle(pool, { schema });

export async function closePool() {
  await pool.end();
}
