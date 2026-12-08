import { requireSession } from "@/lib/auth/session";
import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import { pullOtaBookingsSchema } from "@/lib/validations/ota";
import { pullAuthorizedOtaBookings } from "@/server/services/ota-channel-service";

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const raw = await parseJsonBody(request).catch(() => ({}));
    const parsed = pullOtaBookingsSchema.parse(raw ?? {});
    const result = await pullAuthorizedOtaBookings(session.user.id, parsed.hotelId);
    return apiSuccess(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
