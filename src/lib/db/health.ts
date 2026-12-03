import { pool } from "@/lib/db/client";
import { sanitizeErrorMessage } from "@/lib/utils/redact";

export async function checkDatabase(): Promise<{ ok: boolean }> {
  try {
    await pool.query("select 1");
    return { ok: true };
  } catch (error) {
    console.error(`Database check failed: ${sanitizeErrorMessage(error)}`);
    return { ok: false };
  }
}
