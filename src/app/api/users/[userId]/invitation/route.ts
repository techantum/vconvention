import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { resendManagedInvitation } from "@/server/services/management-service";

export async function POST(request: Request, context: { params: Promise<{ userId: string }> }) {
  try {
    const session = await requireSession(request.headers);
    const { userId } = await context.params;
    return apiSuccess(await resendManagedInvitation(session.user.id, userId));
  } catch (error) {
    return toErrorResponse(error);
  }
}
