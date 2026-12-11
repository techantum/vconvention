import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import {
  getInvoiceForUser,
  updateInvoiceForUser,
  updateInvoiceSchema,
} from "@/server/services/invoice-service";

export async function GET(
  request: Request,
  context: { params: Promise<{ invoiceId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const { invoiceId } = await context.params;
    const validId = z.string().uuid().parse(invoiceId);
    const invoice = await getInvoiceForUser(session.user.id, validId);
    return apiSuccess({ invoice });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ invoiceId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const { invoiceId } = await context.params;
    const validId = z.string().uuid().parse(invoiceId);
    const body = updateInvoiceSchema.parse(await request.json());
    const invoice = await updateInvoiceForUser(session.user.id, validId, body);
    return apiSuccess({ invoice });
  } catch (error) {
    return toErrorResponse(error);
  }
}
