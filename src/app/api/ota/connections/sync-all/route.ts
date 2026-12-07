import { requireSession } from "@/lib/auth/session";
import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import { syncAllChannelsRequestSchema } from "@/lib/validations/ota";
import { syncAllAuthorizedChannels } from "@/server/services/ota-channel-service";

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const body = await parseJsonBody(request);
    const parsed = syncAllChannelsRequestSchema.parse(body);
    const result = await syncAllAuthorizedChannels(session.user.id, parsed.hotelId, {
      daysAhead: parsed.daysAhead,
      includeRates: parsed.includeRates,
    });
    return apiSuccess(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
