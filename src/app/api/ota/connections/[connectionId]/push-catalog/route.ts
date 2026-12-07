import { requireSession } from "@/lib/auth/session";
import { AppError, apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { pushLocalCatalogToChannex } from "@/server/services/ota-channel-service";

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
    const result = await pushLocalCatalogToChannex(session.user.id, connectionId, {
      daysAhead: 30,
    });
    return apiSuccess(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
