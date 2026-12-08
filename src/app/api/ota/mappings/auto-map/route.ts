import { requireSession } from "@/lib/auth/session";
import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import { autoMapRequestSchema } from "@/lib/validations/ota";
import { autoMapAuthorizedConnections } from "@/server/services/ota-channel-service";

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const raw = await parseJsonBody(request).catch(() => ({}));
    const parsed = autoMapRequestSchema.parse(raw ?? {});
    const result = await autoMapAuthorizedConnections(session.user.id, parsed);
    return apiSuccess(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
