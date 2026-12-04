import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { listAuthorizedRoomCategories } from "@/server/services/room-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const url = new URL(request.url);
    const hotelId = url.searchParams.get("hotelId") ?? undefined;
    const activeOnly = url.searchParams.get("activeOnly") === "true";

    const categories = await listAuthorizedRoomCategories(session.user.id, {
      hotelId,
      activeOnly,
    });
    return apiSuccess({ categories });
  } catch (error) {
    return toErrorResponse(error);
  }
}
