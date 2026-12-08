import { requireSession } from "@/lib/auth/session";
import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import { availabilityControlSchema } from "@/lib/validations/ota";
import { pushCategoryAvailabilityControl } from "@/server/services/ota-channel-service";

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const body = await parseJsonBody(request);
    const parsed = availabilityControlSchema.parse(body);
    const result = await pushCategoryAvailabilityControl(session.user.id, parsed);
    return apiSuccess(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
