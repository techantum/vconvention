import { requireSession } from "@/lib/auth/session";
import { AppError, apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import { assignOtaReservationRoomSchema } from "@/lib/validations/ota";
import { assignRoomToOtaReservation } from "@/server/services/ota-channel-service";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  request: Request,
  context: { params: Promise<{ reservationId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const { reservationId } = await context.params;
    if (!UUID_REGEX.test(reservationId)) {
      throw new AppError(400, "INVALID_RESERVATION_ID", "Invalid OTA reservation identifier.");
    }
    const body = await parseJsonBody(request);
    const parsed = assignOtaReservationRoomSchema.parse(body);
    const result = await assignRoomToOtaReservation(session.user.id, reservationId, parsed);
    return apiSuccess(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
