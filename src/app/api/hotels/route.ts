import { requireSession } from "@/lib/auth/session";
import { hotelQuerySchema } from "@/lib/validations/hotels";
import { listAuthorizedHotels } from "@/server/services/hotel-service";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const url = new URL(request.url);
    const parsed = hotelQuerySchema.parse({
      status: url.searchParams.get("status") ?? undefined,
    });
    const hotels = await listAuthorizedHotels(session.user.id, parsed.status);
    return apiSuccess({ hotels });
  } catch (error) {
    return toErrorResponse(error);
  }
}
