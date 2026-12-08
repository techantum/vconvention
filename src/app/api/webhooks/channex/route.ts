import { getServerEnv } from "@/config/env";
import { verifyWebhookSecret } from "@/lib/ota/crypto";
import { AppError, apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import { channexWebhookPayloadSchema } from "@/lib/validations/ota";
import { ingestChannexBookingWebhook } from "@/server/services/ota-channel-service";

export async function GET() {
  return apiSuccess({ provider: "channex", webhook: "ready" });
}

export async function POST(request: Request) {
  try {
    const env = getServerEnv();
    if (env.CHANNEX_WEBHOOK_SECRET) {
      const url = new URL(request.url);
      const provided =
        request.headers.get("x-channex-webhook-secret") ??
        request.headers.get("x-webhook-secret") ??
        url.searchParams.get("secret");

      if (!verifyWebhookSecret(provided, env.CHANNEX_WEBHOOK_SECRET)) {
        throw new AppError(401, "INVALID_WEBHOOK_SECRET", "Invalid Channex webhook secret.");
      }
    }

    const body = await parseJsonBody(request);
    const parsed = channexWebhookPayloadSchema.parse(body);

    const event = parsed.event.toLowerCase();
    if (event === "ping" || event === "test") {
      return apiSuccess({ received: true, event });
    }

    if (event.includes("booking")) {
      const result = await ingestChannexBookingWebhook({
        event,
        propertyId: parsed.property_id ?? undefined,
        revisionId: parsed.revision_id ?? undefined,
        bookingId: parsed.booking_id ?? undefined,
        payload: parsed.payload ?? undefined,
      });
      return apiSuccess({ received: true, event, ...result });
    }

    return apiSuccess({ received: true, event, ignored: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
