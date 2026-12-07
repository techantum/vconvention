import { requireSession } from "@/lib/auth/session";
import { AppError, apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { syncChannelRequestSchema } from "@/lib/validations/ota";
import { syncAuthorizedChannel } from "@/server/services/ota-channel-service";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  request: Request,
  context: { params: Promise<{ connectionId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const { connectionId } = await context.params;
    if (!UUID_REGEX.test(connectionId)) {
      throw new AppError(400, "INVALID_CONNECTION_ID", "Invalid channel connection identifier.");
    }
    let rawBody: unknown = {};
    try {
      rawBody = await request.json();
    } catch {
      rawBody = {};
    }
    const parsed = syncChannelRequestSchema.parse(rawBody);
    const result = await syncAuthorizedChannel(session.user.id, connectionId, parsed);
    return apiSuccess(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
