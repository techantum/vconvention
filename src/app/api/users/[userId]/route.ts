import { requireSession } from "@/lib/auth/session";
import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import {
  getManagedUser,
  requireGlobalManagementPermission,
  updateManagedUser,
} from "@/server/services/management-service";

export async function GET(request: Request, context: { params: Promise<{ userId: string }> }) {
  try {
    const session = await requireSession(request.headers);
    const access = await requireGlobalManagementPermission(session.user.id, "users.view");
    const { userId } = await context.params;
    return apiSuccess({ user: await getManagedUser(userId, access) });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ userId: string }> }) {
  try {
    const session = await requireSession(request.headers);
    const { userId } = await context.params;
    return apiSuccess({
      user: await updateManagedUser(session.user.id, userId, await parseJsonBody(request)),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
