import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { allPermissionDefinitions } from "@/lib/permissions/catalog";
import { requireGlobalManagementPermission } from "@/server/services/management-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    await requireGlobalManagementPermission(session.user.id, "roles.view");
    return apiSuccess({ permissions: allPermissionDefinitions() });
  } catch (error) {
    return toErrorResponse(error);
  }
}
