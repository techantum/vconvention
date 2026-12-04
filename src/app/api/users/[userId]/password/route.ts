import { requireSession } from "@/lib/auth/session";
import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import { resetManagedUserPassword } from "@/server/services/management-service";

export async function PATCH(request: Request, context: { params: Promise<{ userId: string }> }) {
  try {
    const session = await requireSession(request.headers);
    const { userId } = await context.params;
    return apiSuccess(
      await resetManagedUserPassword(session.user.id, userId, await parseJsonBody(request)),
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
