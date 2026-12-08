import { requireSession } from "@/lib/auth/session";
import { AppError, apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import { updateChannelConnectionSchema } from "@/lib/validations/ota";
import {
  deleteAuthorizedChannelConnection,
  updateAuthorizedChannelConnection,
} from "@/server/services/ota-channel-service";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ connectionId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const { connectionId } = await context.params;
    if (!UUID_REGEX.test(connectionId)) {
      throw new AppError(400, "INVALID_CONNECTION_ID", "Invalid channel connection identifier.");
    }
    const body = await parseJsonBody(request);
    const parsed = updateChannelConnectionSchema.parse(body);
    const connection = await updateAuthorizedChannelConnection(
      session.user.id,
      connectionId,
      parsed,
    );
    return apiSuccess({ connection });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ connectionId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const { connectionId } = await context.params;
    if (!UUID_REGEX.test(connectionId)) {
      throw new AppError(400, "INVALID_CONNECTION_ID", "Invalid channel connection identifier.");
    }
    const result = await deleteAuthorizedChannelConnection(session.user.id, connectionId);
    return apiSuccess(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
