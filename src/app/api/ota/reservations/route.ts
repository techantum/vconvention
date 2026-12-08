import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { listAuthorizedOtaReservations } from "@/server/services/ota-channel-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const url = new URL(request.url);
    const overview = await listAuthorizedOtaReservations(session.user.id, {
      hotelId: url.searchParams.get("hotelId") || undefined,
      channel: url.searchParams.get("channel") || undefined,
      syncState: url.searchParams.get("syncState") || undefined,
      search: url.searchParams.get("search") || undefined,
    });
    return apiSuccess(overview);
  } catch (error) {
    return toErrorResponse(error);
  }
}
