import { requireSession } from "@/lib/auth/session";
import { hotelIdParamSchema, hotelUpdateSchema } from "@/lib/validations/hotels";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { getAuthorizedHotel, updateAuthorizedHotel } from "@/server/services/hotel-service";

export async function GET(request: Request, context: { params: Promise<{ hotelId: string }> }) {
  try {
    const session = await requireSession(request.headers);
    const { hotelId } = await context.params;
    const validId = hotelIdParamSchema.parse(hotelId);
    const hotel = await getAuthorizedHotel(session.user.id, validId);
    return apiSuccess({ hotel });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ hotelId: string }> }) {
  try {
    const session = await requireSession(request.headers);
    const { hotelId } = await context.params;
    const validId = hotelIdParamSchema.parse(hotelId);
    const body = hotelUpdateSchema.parse(await request.json());
    const hotel = await updateAuthorizedHotel(session.user.id, validId, body);
    return apiSuccess({ hotel });
  } catch (error) {
    return toErrorResponse(error);
  }
}
