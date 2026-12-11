import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import {
  createInvoiceForUser,
  createInvoiceSchema,
  listInvoicesForUser,
} from "@/server/services/invoice-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const url = new URL(request.url);
    const hotelId = url.searchParams.get("hotelId");
    const data = await listInvoicesForUser(session.user.id, hotelId);
    return apiSuccess(data);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const body = createInvoiceSchema.parse(await request.json());
    const invoice = await createInvoiceForUser(session.user.id, body);
    return apiSuccess({ invoice }, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
