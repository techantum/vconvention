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

/**
 * Supabase's shared pooler (`*.pooler.supabase.com`) exposes:
 * - port 5432: Session mode (strictly capped at 15 total clients across all consumers)
 * - port 6543: Transaction mode (high concurrency for application runtime queries)
 *
 * Route runtime app traffic to port 6543 when a Supabase session pooler URL is provided
 * so Next.js + Better Auth don't exhaust the 15-client session pool, while leaving
 * `DATABASE_URL` untouched for `drizzle-kit` migrations.
 */
export function resolveRuntimeDatabaseUrl(databaseUrl: string): string {
  try {
    const parsed = new URL(databaseUrl);
    if (
      parsed.hostname.endsWith(".pooler.supabase.com") &&
      (parsed.port === "5432" || parsed.port === "")
    ) {
      parsed.port = "6543";
      return parsed.toString();
    }
  } catch {
    // Keep original URL if it cannot be parsed.
  }
  return databaseUrl;
}

export function isTransientDbError(error: unknown): boolean {
  const parts: string[] = [];
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current; depth += 1) {
    if (current instanceof Error) {
      parts.push(current.message);
      const code = (current as { code?: unknown }).code;
      if (typeof code === "string") parts.push(code);
      current = (current as { cause?: unknown }).cause;
    } else {
      break;
    }
  }
  const combined = parts.join(" ").toLowerCase();
  return (
    combined.includes("emaxconnsession") ||
    combined.includes("max clients") ||
    combined.includes("too many clients") ||
    combined.includes("connection terminated") ||
    combined.includes("econnreset") ||
    combined.includes("etimedout") ||
    combined.includes("53300")
  );
}

export async function withDbRetry<T>(
  operation: () => Promise<T>,
  maxAttempts = 3,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt >= maxAttempts || !isTransientDbError(error)) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 150 * attempt));
    }
  }
  throw lastError;
}

function createPool(databaseUrl: string) {
  const isProd = process.env.NODE_ENV === "production";
  const runtimeUrl = resolveRuntimeDatabaseUrl(databaseUrl);
  const pool = new Pool({
    connectionString: runtimeUrl,
    max: isProd ? 5 : 3,
    connectionTimeoutMillis: 15_000,
    idleTimeoutMillis: isProd ? 10_000 : 5_000,
    allowExitOnIdle: true,
    ssl: databaseSslFor(runtimeUrl),
  });

  pool.on("error", (error) => {
    console.error(`Database pool error: ${sanitizeErrorMessage(error)}`);
  });

  return pool;
}

function getPool() {
  const { DATABASE_URL } = getServerEnv();
  const runtimeUrl = resolveRuntimeDatabaseUrl(DATABASE_URL);
  if (globalForDb.vconventionPool && globalForDb.vconventionPoolUrl === runtimeUrl) {
    return globalForDb.vconventionPool;
  }

  const previous = globalForDb.vconventionPool;
  if (previous) {
    void previous.end().catch(() => undefined);
  }

  const pool = createPool(DATABASE_URL);
  globalForDb.vconventionPool = pool;
  globalForDb.vconventionPoolUrl = runtimeUrl;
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
