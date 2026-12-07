import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { listReservationsQuerySchema } from "@/lib/validations/reservations";
import { listReservationsWorkspace } from "@/server/services/reservation-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const url = new URL(request.url);
    const query = listReservationsQuerySchema.parse({
      hotelId: url.searchParams.get("hotelId") || undefined,
      source: url.searchParams.get("source") || undefined,
      status: url.searchParams.get("status") || undefined,
      q: url.searchParams.get("q") || undefined,
    });
    const data = await listReservationsWorkspace(session.user.id, query);
    return apiSuccess(data);
  } catch (error) {
    return toErrorResponse(error);
  }
}
