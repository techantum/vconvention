import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { roomCategoryPayloadSchema, roomCategoryQuerySchema } from "@/lib/validations/room-categories";
import {
  createAuthorizedRoomCategory,
  listAuthorizedRoomCategories,
} from "@/server/services/room-category-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const url = new URL(request.url);
    const query = roomCategoryQuerySchema.parse({
      status:
        url.searchParams.get("activeOnly") === "true"
          ? "active"
          : url.searchParams.get("status") ?? undefined,
      hotelId: url.searchParams.get("hotelId") ?? undefined,
    });
    const categories = await listAuthorizedRoomCategories(session.user.id, query);
    return apiSuccess({ categories });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const payload = roomCategoryPayloadSchema.parse(await request.json());
    const category = await createAuthorizedRoomCategory(session.user.id, payload);
    return apiSuccess({ category }, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
