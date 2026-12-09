import { requireSession } from "@/lib/auth/session";
import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import {
  extensionIdParamSchema,
  updateStayExtensionSchema,
} from "@/lib/validations/stay-extensions";
import {
  decideOrUpdateStayExtension,
  getAuthorizedStayExtension,
} from "@/server/services/stay-extension-service";

export async function GET(
  request: Request,
  context: { params: Promise<{ extensionId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const { extensionId } = await context.params;
    const validId = extensionIdParamSchema.parse(extensionId);
    const result = await getAuthorizedStayExtension(session.user.id, validId);
    return apiSuccess(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ extensionId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const { extensionId } = await context.params;
    const validId = extensionIdParamSchema.parse(extensionId);
    const body = await parseJsonBody(request);
    const parsed = updateStayExtensionSchema.parse(body);
    const result = await decideOrUpdateStayExtension(session.user.id, validId, parsed);
    return apiSuccess(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
