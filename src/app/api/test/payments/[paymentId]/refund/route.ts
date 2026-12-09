import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { testPaymentLedger } from "@/lib/payments/test-payment-ledger";
import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import {
  ensureTestPaymentApiIsEnabled,
  requireTestPaymentPermission,
} from "@/server/services/test-payment-permission";

const refundTestPaymentSchema = z
  .object({
    amountMinorUnits: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    idempotencyKey: z.string().trim().min(8).max(100),
  })
  .strict();

export async function POST(
  request: Request,
  context: RouteContext<"/api/test/payments/[paymentId]/refund">,
) {
  try {
    ensureTestPaymentApiIsEnabled();
    const session = await requireSession(request.headers);
    const { paymentId } = await context.params;
    const payment = testPaymentLedger.get(session.user.id, z.uuid().parse(paymentId));
    await requireTestPaymentPermission(session.user.id, payment.hotelId, "update");
    const body = refundTestPaymentSchema.parse(await parseJsonBody(request));
    const refundedPayment = testPaymentLedger.refund(
      session.user.id,
      payment.paymentId,
      body.amountMinorUnits,
      body.idempotencyKey,
    );

    return apiSuccess({ payment: refundedPayment });
  } catch (error) {
    return toErrorResponse(error);
  }
}
