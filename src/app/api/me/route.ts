import { requireSession } from "@/lib/auth/session";
import { loadAccessContext, toPublicAccess } from "@/server/services/access-service";
import { AppError, apiSuccess, toErrorResponse } from "@/lib/utils/api";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const access = await loadAccessContext(session.user.id);
    if (!access) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
    }

    return apiSuccess({
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      ...toPublicAccess(access),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
