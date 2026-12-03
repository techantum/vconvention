/**
 * Hosted Postgres (including Supabase) requires TLS.
 * Local Docker/Postgres on loopback does not.
 */
export function databaseSslFor(connectionString: string):
  | { rejectUnauthorized: false }
  | undefined {
  try {
    const { hostname } = new URL(connectionString);
    if (hostname === "localhost" || hostname === "127.0.0.1") {
      return undefined;
    }
  } catch {
    return { rejectUnauthorized: false };
  }

  return { rejectUnauthorized: false };
}
