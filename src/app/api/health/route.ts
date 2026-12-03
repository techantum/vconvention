import { getPublicAppName } from "@/config/env";
import { checkDatabase } from "@/lib/db/health";
import { apiFailure, apiSuccess } from "@/lib/utils/api";

export async function GET() {
  const database = await checkDatabase();
  const payload = {
    service: getPublicAppName(),
    status: database.ok ? "ok" : "degraded",
    database: database.ok ? "up" : "down",
    timestamp: new Date().toISOString(),
  };

  if (!database.ok) {
    return apiFailure(503, "DATABASE_UNAVAILABLE", "Database is unavailable.");
  }

  return apiSuccess(payload);
}
