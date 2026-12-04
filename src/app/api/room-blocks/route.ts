import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { createRoomBlockSchema } from "@/lib/validations/rooms";
import { createRoomBlock, listAuthorizedRoomBlocks } from "@/server/services/room-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const url = new URL(request.url);
    const hotelId = url.searchParams.get("hotelId") || undefined;
    const roomId = url.searchParams.get("roomId") || undefined;
    const statusParam = url.searchParams.get("status");
    const status =
      statusParam === "active" || statusParam === "released" || statusParam === "expired"
        ? statusParam
        : undefined;

    const blocks = await listAuthorizedRoomBlocks(session.user.id, {
      hotelId,
      roomId,
      status,
    });
    return apiSuccess({ blocks });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const body = await request.json();
    const parsed = createRoomBlockSchema.parse(body);
    const block = await createRoomBlock(session.user.id, parsed);
    return apiSuccess({ block }, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
