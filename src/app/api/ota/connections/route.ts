import { requireSession } from "@/lib/auth/session";
import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import { createChannelConnectionSchema } from "@/lib/validations/ota";
import {
  createAuthorizedChannelConnection,
  listAuthorizedChannelConnections,
} from "@/server/services/ota-channel-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const url = new URL(request.url);
    const hotelId = url.searchParams.get("hotelId") || undefined;
    const overview = await listAuthorizedChannelConnections(session.user.id, hotelId);
    return apiSuccess(overview);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const body = await parseJsonBody(request);
    const parsed = createChannelConnectionSchema.parse(body);
    const result = await createAuthorizedChannelConnection(session.user.id, parsed);
    return apiSuccess(result, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
