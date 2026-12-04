import { requireSession } from "@/lib/auth/session";
import { AppError, apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { releaseRoomBlockSchema } from "@/lib/validations/rooms";
import { releaseRoomBlock } from "@/server/services/room-service";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  request: Request,
  context: { params: Promise<{ blockId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const { blockId } = await context.params;
    if (!UUID_REGEX.test(blockId)) {
      throw new AppError(400, "INVALID_BLOCK_ID", "Invalid block identifier.");
    }
    const body = await request.json().catch(() => ({}));
    const parsed = releaseRoomBlockSchema.parse(body);
    const block = await releaseRoomBlock(session.user.id, blockId, parsed);
    return apiSuccess({ block });
  } catch (error) {
    return toErrorResponse(error);
  }
}
