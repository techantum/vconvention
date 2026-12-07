import { requireSession } from "@/lib/auth/session";
import { AppError, apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { updateOtaConflictStatusSchema } from "@/lib/validations/rooms";
import { updateAuthorizedOtaConflictStatus } from "@/server/services/room-service";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ logId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const { logId } = await context.params;
    if (!UUID_REGEX.test(logId)) {
      throw new AppError(400, "INVALID_LOG_ID", "Invalid OTA sync log identifier.");
    }
    const body = await request.json();
    const parsed = updateOtaConflictStatusSchema.parse(body);
    const log = await updateAuthorizedOtaConflictStatus(session.user.id, logId, parsed);
    return apiSuccess({ log });
  } catch (error) {
    return toErrorResponse(error);
  }
}
