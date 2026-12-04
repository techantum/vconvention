import { requireSession } from "@/lib/auth/session";
import { AppError, apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { updateRoomSchema } from "@/lib/validations/rooms";
import { getRoomDetails, updateRoomDetails } from "@/server/services/room-service";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  request: Request,
  context: { params: Promise<{ roomId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const { roomId } = await context.params;
    if (!UUID_REGEX.test(roomId)) {
      throw new AppError(400, "INVALID_ROOM_ID", "Invalid room identifier.");
    }
    const details = await getRoomDetails(session.user.id, roomId);
    return apiSuccess(details);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ roomId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const { roomId } = await context.params;
    if (!UUID_REGEX.test(roomId)) {
      throw new AppError(400, "INVALID_ROOM_ID", "Invalid room identifier.");
    }
    const body = await request.json();
    const parsed = updateRoomSchema.parse(body);
    const room = await updateRoomDetails(session.user.id, roomId, parsed);
    return apiSuccess({ room });
  } catch (error) {
    return toErrorResponse(error);
  }
}
