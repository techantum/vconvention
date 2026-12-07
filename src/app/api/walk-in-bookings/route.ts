import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import {
  createWalkInBookingSchema,
  walkInWorkspaceQuerySchema,
} from "@/lib/validations/walk-in-bookings";
import {
  createWalkInBooking,
  getWalkInWorkspaceData,
} from "@/server/services/walk-in-booking-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const url = new URL(request.url);
    const query = walkInWorkspaceQuerySchema.parse({
      hotelId: url.searchParams.get("hotelId") || undefined,
      startDate: url.searchParams.get("startDate") || undefined,
      endDate: url.searchParams.get("endDate") || undefined,
    });
    const workspace = await getWalkInWorkspaceData(session.user.id, query);
    return apiSuccess(workspace);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const body = await request.json();
    const parsed = createWalkInBookingSchema.parse(body);
    const result = await createWalkInBooking(session.user.id, parsed);
    return apiSuccess(result, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
