import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import {
  employeeIdSchema,
  employeePayloadSchema,
  employeeStatusSchema,
} from "@/lib/validations/employees";
import {
  deleteAuthorizedEmployee,
  getAuthorizedEmployee,
  setAuthorizedEmployeeStatus,
  updateAuthorizedEmployee,
} from "@/server/services/employee-service";

type EmployeeRouteContext = {
  params: Promise<{ employeeId: string }>;
};

export async function GET(request: Request, context: EmployeeRouteContext) {
  try {
    const session = await requireSession(request.headers);
    const { employeeId } = await context.params;
    const id = employeeIdSchema.parse(employeeId);
    const employee = await getAuthorizedEmployee(session.user.id, id);
    return apiSuccess({ employee });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PUT(request: Request, context: EmployeeRouteContext) {
  try {
    const session = await requireSession(request.headers);
    const { employeeId } = await context.params;
    const id = employeeIdSchema.parse(employeeId);
    const payload = employeePayloadSchema.parse(await request.json());
    const employee = await updateAuthorizedEmployee(session.user.id, id, payload);
    return apiSuccess({ employee });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: EmployeeRouteContext) {
  try {
    const session = await requireSession(request.headers);
    const { employeeId } = await context.params;
    const id = employeeIdSchema.parse(employeeId);
    const payload = employeeStatusSchema.parse(await request.json());
    const employee = await setAuthorizedEmployeeStatus(session.user.id, id, payload.status);
    return apiSuccess({ employee });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: Request, context: EmployeeRouteContext) {
  try {
    const session = await requireSession(request.headers);
    const { employeeId } = await context.params;
    const id = employeeIdSchema.parse(employeeId);
    const result = await deleteAuthorizedEmployee(session.user.id, id);
    return apiSuccess(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
