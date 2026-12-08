import { requireSession } from "@/lib/auth/session";
import { AppError, apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { retryOtaReservationSync } from "@/server/services/ota-channel-service";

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
    const result = await retryOtaReservationSync(session.user.id, reservationId);
    return apiSuccess(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
