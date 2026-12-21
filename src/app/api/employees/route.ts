import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { employeePayloadSchema, employeeQuerySchema } from "@/lib/validations/employees";
import {
  createAuthorizedEmployee,
  listAuthorizedEmployees,
} from "@/server/services/employee-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const url = new URL(request.url);
    const query = employeeQuerySchema.parse({
      hotelId: url.searchParams.get("hotelId") ?? undefined,
    });
    const employees = await listAuthorizedEmployees(session.user.id, query);
    return apiSuccess({ employees });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const payload = employeePayloadSchema.parse(await request.json());
    const employee = await createAuthorizedEmployee(session.user.id, payload);
    return apiSuccess({ employee }, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
