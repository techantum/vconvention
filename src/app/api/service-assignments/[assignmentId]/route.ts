import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import {
  serviceAssignmentDutySchema,
  serviceAssignmentIdSchema,
  serviceAssignmentPayloadSchema,
} from "@/lib/validations/service-assignments";
import {
  getAuthorizedServiceAssignment,
  setAuthorizedServiceAssignmentDuty,
  updateAuthorizedServiceAssignment,
} from "@/server/services/service-assignment-service";

type ServiceAssignmentRouteContext = {
  params: Promise<{ assignmentId: string }>;
};

export async function GET(request: Request, context: ServiceAssignmentRouteContext) {
  try {
    const session = await requireSession(request.headers);
    const { assignmentId } = await context.params;
    const id = serviceAssignmentIdSchema.parse(assignmentId);
    const assignment = await getAuthorizedServiceAssignment(session.user.id, id);
    return apiSuccess({ assignment });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PUT(request: Request, context: ServiceAssignmentRouteContext) {
  try {
    const session = await requireSession(request.headers);
    const { assignmentId } = await context.params;
    const id = serviceAssignmentIdSchema.parse(assignmentId);
    const payload = serviceAssignmentPayloadSchema.parse(await request.json());
    const assignment = await updateAuthorizedServiceAssignment(session.user.id, id, payload);
    return apiSuccess({ assignment });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: ServiceAssignmentRouteContext) {
  try {
    const session = await requireSession(request.headers);
    const { assignmentId } = await context.params;
    const id = serviceAssignmentIdSchema.parse(assignmentId);
    const payload = serviceAssignmentDutySchema.parse(await request.json());
    const assignment = await setAuthorizedServiceAssignmentDuty(
      session.user.id,
      id,
      payload.onDuty,
    );
    return apiSuccess({ assignment });
  } catch (error) {
    return toErrorResponse(error);
  }
}
