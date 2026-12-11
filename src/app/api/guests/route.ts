import { requireSession } from "@/lib/auth/session";
import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import { listGuestsQuerySchema, upsertGuestSchema } from "@/lib/validations/guests";
import { createGuestProfile, listGuestsDirectory } from "@/server/services/guest-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const url = new URL(request.url);
    const query = listGuestsQuerySchema.parse({
      hotelId: url.searchParams.get("hotelId") || undefined,
      segment: url.searchParams.get("segment") || undefined,
      stayStatus: url.searchParams.get("stayStatus") || undefined,
      kycStatus: url.searchParams.get("kycStatus") || undefined,
      q: url.searchParams.get("q") || undefined,
    });
    const data = await listGuestsDirectory(session.user.id, query);
    return apiSuccess(data);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const body = await parseJsonBody(request);
    const parsed = upsertGuestSchema.parse(body);
    const result = await createGuestProfile(session.user.id, parsed);
    return apiSuccess(result, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
