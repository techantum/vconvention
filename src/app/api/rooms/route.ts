import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { createRoomSchema, roomListQuerySchema } from "@/lib/validations/rooms";
import { createRoom, getRoomInventoryDashboardData } from "@/server/services/room-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const url = new URL(request.url);
    const parsed = roomListQuerySchema.parse({
      hotelId: url.searchParams.get("hotelId") || undefined,
      categoryId: url.searchParams.get("categoryId") || undefined,
      floor: url.searchParams.get("floor") || undefined,
      status: url.searchParams.get("status") || undefined,
      q: url.searchParams.get("q") || undefined,
    });

    const data = await getRoomInventoryDashboardData(session.user.id, parsed);
    return apiSuccess(data);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const body = await request.json();
    const parsed = createRoomSchema.parse(body);
    const room = await createRoom(session.user.id, parsed);
    return apiSuccess({ room }, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
