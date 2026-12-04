import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { otaResyncSchema } from "@/lib/validations/rooms";
import {
  listAuthorizedOtaSyncLogs,
  triggerAuthorizedOtaResync,
} from "@/server/services/room-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const url = new URL(request.url);
    const hotelId = url.searchParams.get("hotelId") || undefined;
    const logs = await listAuthorizedOtaSyncLogs(session.user.id, hotelId);
    return apiSuccess({ logs });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const body = await request.json();
    const parsed = otaResyncSchema.parse(body);
    const log = await triggerAuthorizedOtaResync(session.user.id, parsed);
    return apiSuccess({ log }, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
