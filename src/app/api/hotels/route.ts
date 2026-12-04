import { requireSession } from "@/lib/auth/session";
import { hotelCreateSchema, hotelQuerySchema } from "@/lib/validations/hotels";
import { createAuthorizedHotel, listAuthorizedHotels } from "@/server/services/hotel-service";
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

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const body = hotelCreateSchema.parse(await request.json());
    const hotel = await createAuthorizedHotel(session.user.id, body);
    return apiSuccess({ hotel }, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
