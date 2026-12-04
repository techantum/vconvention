import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import {
  serviceAssignmentPayloadSchema,
  serviceAssignmentQuerySchema,
} from "@/lib/validations/service-assignments";
import {
  createAuthorizedServiceAssignment,
  listAuthorizedServiceAssignments,
} from "@/server/services/service-assignment-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const url = new URL(request.url);
    const query = serviceAssignmentQuerySchema.parse({
      hotelId: url.searchParams.get("hotelId") ?? undefined,
    });
    const assignments = await listAuthorizedServiceAssignments(session.user.id, query);
    return apiSuccess({ assignments });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const payload = serviceAssignmentPayloadSchema.parse(await request.json());
    const assignment = await createAuthorizedServiceAssignment(session.user.id, payload);
    return apiSuccess({ assignment }, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
