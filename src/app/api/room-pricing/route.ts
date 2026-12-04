import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { ratePlanPayloadSchema, roomPricingQuerySchema } from "@/lib/validations/room-pricing";
import { createAuthorizedRatePlan, listAuthorizedRatePlans } from "@/server/services/room-pricing-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const url = new URL(request.url);
    const query = roomPricingQuerySchema.parse({
      hotelId: url.searchParams.get("hotelId") ?? undefined,
      roomCategoryId: url.searchParams.get("roomCategoryId") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
    });
    const ratePlans = await listAuthorizedRatePlans(session.user.id, query);
    return apiSuccess({ ratePlans });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const payload = ratePlanPayloadSchema.parse(await request.json());
    const ratePlan = await createAuthorizedRatePlan(session.user.id, payload);
    return apiSuccess({ ratePlan }, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
