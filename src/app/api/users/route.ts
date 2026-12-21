import { requireSession } from "@/lib/auth/session";
import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import {
  createManagedUser,
  listManagedUsers,
  requireGlobalManagementPermission,
} from "@/server/services/management-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const access = await requireGlobalManagementPermission(session.user.id, "users.view");
    return apiSuccess({ users: await listManagedUsers(access) });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    return apiSuccess(await createManagedUser(session.user.id, await parseJsonBody(request)), 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
