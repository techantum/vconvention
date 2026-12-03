import { requireSession } from "@/lib/auth/session";
import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import { updateManagedRole } from "@/server/services/management-service";

export async function PATCH(request: Request, context: { params: Promise<{ roleId: string }> }) {
  try {
    const session = await requireSession(request.headers);
    const { roleId } = await context.params;
    return apiSuccess({
      role: await updateManagedRole(session.user.id, roleId, await parseJsonBody(request)),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
