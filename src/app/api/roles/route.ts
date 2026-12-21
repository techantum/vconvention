import { requireSession } from "@/lib/auth/session";
import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import {
  createManagedRole,
  listManagedRoles,
  requireGlobalManagementPermission,
} from "@/server/services/management-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const access = await requireGlobalManagementPermission(session.user.id, "roles.view");
    return apiSuccess({ roles: await listManagedRoles(access) });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    return apiSuccess(
      { role: await createManagedRole(session.user.id, await parseJsonBody(request)) },
      201,
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
