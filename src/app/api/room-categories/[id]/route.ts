import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import {
  roomCategoryIdSchema,
  roomCategoryPayloadSchema,
  roomCategoryStatusSchema,
} from "@/lib/validations/room-categories";
import {
  getAuthorizedRoomCategory,
  setAuthorizedRoomCategoryStatus,
  updateAuthorizedRoomCategory,
} from "@/server/services/room-category-service";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession(request.headers);
    const { id } = await context.params;
    const categoryId = roomCategoryIdSchema.parse(id);
    const category = await getAuthorizedRoomCategory(session.user.id, categoryId);
    return apiSuccess({ category });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession(request.headers);
    const { id } = await context.params;
    const categoryId = roomCategoryIdSchema.parse(id);
    const payload = roomCategoryPayloadSchema.parse(await request.json());
    const category = await updateAuthorizedRoomCategory(session.user.id, categoryId, payload);
    return apiSuccess({ category });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession(request.headers);
    const { id } = await context.params;
    const categoryId = roomCategoryIdSchema.parse(id);
    const payload = roomCategoryStatusSchema.parse(await request.json());
    const category = await setAuthorizedRoomCategoryStatus(session.user.id, categoryId, payload.status);
    return apiSuccess({ category });
  } catch (error) {
    return toErrorResponse(error);
  }
}
