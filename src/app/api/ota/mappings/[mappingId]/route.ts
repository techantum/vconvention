import { requireSession } from "@/lib/auth/session";
import { AppError, apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import { updateRoomRateMappingSchema } from "@/lib/validations/ota";
import {
  deleteAuthorizedRoomRateMapping,
  updateAuthorizedRoomRateMapping,
} from "@/server/services/ota-channel-service";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ mappingId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const { mappingId } = await context.params;
    if (!UUID_REGEX.test(mappingId)) {
      throw new AppError(400, "INVALID_MAPPING_ID", "Invalid mapping identifier.");
    }
    const body = await parseJsonBody(request);
    const parsed = updateRoomRateMappingSchema.parse(body);
    const mapping = await updateAuthorizedRoomRateMapping(session.user.id, mappingId, parsed);
    return apiSuccess({ mapping });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ mappingId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const { mappingId } = await context.params;
    if (!UUID_REGEX.test(mappingId)) {
      throw new AppError(400, "INVALID_MAPPING_ID", "Invalid mapping identifier.");
    }
    const result = await deleteAuthorizedRoomRateMapping(session.user.id, mappingId);
    return apiSuccess(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
