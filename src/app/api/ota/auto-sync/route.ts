import { getServerEnv } from "@/config/env";
import { requireSession } from "@/lib/auth/session";
import { verifyWebhookSecret } from "@/lib/ota/crypto";
import { AppError, apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import { autoSyncRequestSchema } from "@/lib/validations/ota";
import { runAuthorizedAutoSync, runAutoSyncCycle } from "@/server/services/ota-channel-service";

/**
 * Triggers two-way OTA auto-sync (outbound ARI + inbound booking feed pull).
 *
 * Accepts either:
 * 1. A cron secret (`Authorization: Bearer <secret>` or `x-cron-secret`) matching
 *    `OTA_AUTO_SYNC_SECRET` (or `CHANNEX_WEBHOOK_SECRET`), for unattended scheduled jobs.
 * 2. An authenticated staff session with OTA update permission, for dashboard auto-sync.
 */
export async function POST(request: Request) {
  try {
    const raw = await parseJsonBody(request).catch(() => ({}));
    const parsed = autoSyncRequestSchema.parse(raw ?? {});

    const env = getServerEnv();
    const cronSecret = env.OTA_AUTO_SYNC_SECRET ?? env.CHANNEX_WEBHOOK_SECRET;
    const authHeader = request.headers.get("authorization");
    const bearerToken = authHeader?.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
      : null;
    const providedCron = request.headers.get("x-cron-secret") ?? bearerToken;

    if (providedCron) {
      if (!cronSecret || !verifyWebhookSecret(providedCron, cronSecret)) {
        throw new AppError(401, "INVALID_CRON_SECRET", "Invalid OTA auto-sync secret.");
      }
      const result = await runAutoSyncCycle({
        hotelIds: parsed.hotelId ? [parsed.hotelId] : undefined,
        daysAhead: parsed.daysAhead,
        includeRates: parsed.includeRates,
        pullBookings: parsed.pullBookings,
        onlyStaleSeconds: parsed.onlyStaleSeconds,
        triggeredBy: null,
      });
      return apiSuccess(result);
    }

    const session = await requireSession(request.headers);
    const result = await runAuthorizedAutoSync(session.user.id, parsed);
    return apiSuccess(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
