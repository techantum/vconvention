import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import {
  availabilityCalendarQuerySchema,
  getAvailabilityCalendarData,
} from "@/server/services/availability-calendar-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const url = new URL(request.url);
    const parsed = availabilityCalendarQuerySchema.parse({
      hotelId: url.searchParams.get("hotelId") || undefined,
      categoryId: url.searchParams.get("categoryId") || undefined,
      startDate: url.searchParams.get("startDate") || undefined,
      endDate: url.searchParams.get("endDate") || undefined,
    });
    const data = await getAvailabilityCalendarData(session.user.id, parsed);
    return apiSuccess(data);
  } catch (error) {
    return toErrorResponse(error);
  }
}
