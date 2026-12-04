import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { createRoomAllocationSchema } from "@/lib/validations/rooms";
import { createRoomAllocation } from "@/server/services/room-service";

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const body = await request.json();
    const parsed = createRoomAllocationSchema.parse(body);
    const allocation = await createRoomAllocation(session.user.id, parsed);
    return apiSuccess({ allocation }, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
