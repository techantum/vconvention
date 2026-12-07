import { requireSession } from "@/lib/auth/session";
import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import { createRoomRateMappingSchema } from "@/lib/validations/ota";
import {
  createAuthorizedRoomRateMapping,
  listAuthorizedRoomRateMappings,
} from "@/server/services/ota-channel-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const url = new URL(request.url);
    const hotelId = url.searchParams.get("hotelId") || undefined;
    const channelConnectionId = url.searchParams.get("channelConnectionId") || undefined;
    const mappings = await listAuthorizedRoomRateMappings(
      session.user.id,
      hotelId,
      channelConnectionId,
    );
    return apiSuccess({ mappings });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const body = await parseJsonBody(request);
    const parsed = createRoomRateMappingSchema.parse(body);
    const mapping = await createAuthorizedRoomRateMapping(session.user.id, parsed);
    return apiSuccess({ mapping }, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
