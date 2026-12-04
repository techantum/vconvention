import { requireSession } from "@/lib/auth/session";
import { addDaysIso, todayIsoDate } from "@/lib/rooms/rules";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { roomAvailabilityQuerySchema } from "@/lib/validations/rooms";
import { getRoomAvailabilityData } from "@/server/services/room-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const url = new URL(request.url);
    const defaultStart = todayIsoDate();
    const defaultEnd = addDaysIso(defaultStart, 1);

    const parsed = roomAvailabilityQuerySchema.parse({
      hotelId: url.searchParams.get("hotelId") || undefined,
      startDate: url.searchParams.get("startDate") || defaultStart,
      endDate: url.searchParams.get("endDate") || defaultEnd,
      categoryId: url.searchParams.get("categoryId") || undefined,
      floor: url.searchParams.get("floor") || undefined,
      state: url.searchParams.get("state") || undefined,
    });

    const data = await getRoomAvailabilityData(session.user.id, parsed);
    return apiSuccess(data);
  } catch (error) {
    return toErrorResponse(error);
  }
}
