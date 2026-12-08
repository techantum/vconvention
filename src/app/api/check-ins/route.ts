import { requireSession } from "@/lib/auth/session";
import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import {
  completeCheckInSchema,
  listCheckInsQuerySchema,
} from "@/lib/validations/check-ins";
import {
  completeGuestCheckIn,
  listCheckInsWorkspace,
} from "@/server/services/check-in-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const { searchParams } = new URL(request.url);
    const query = listCheckInsQuerySchema.parse({
      hotelId: searchParams.get("hotelId") ?? "all",
      categoryId: searchParams.get("categoryId") ?? "all",
      source: searchParams.get("source") ?? "all",
      status: searchParams.get("status") ?? "all",
      q: searchParams.get("q") ?? "",
    });
    const result = await listCheckInsWorkspace(session.user.id, query);
    return apiSuccess(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const body = await parseJsonBody(request);
    const parsed = completeCheckInSchema.parse(body);
    const result = await completeGuestCheckIn(session.user.id, parsed);
    return apiSuccess(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
