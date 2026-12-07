import { requireSession } from "@/lib/auth/session";
import { AppError, apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { changeRoomStatusSchema } from "@/lib/validations/rooms";
import { changeRoomStatus } from "@/server/services/room-service";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function handleStatusChange(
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
    const parsed = changeRoomStatusSchema.parse(body);
    const result = await changeRoomStatus(session.user.id, roomId, parsed);
    return apiSuccess(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ roomId: string }> },
) {
  return handleStatusChange(request, context);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ roomId: string }> },
) {
  return handleStatusChange(request, context);
}
