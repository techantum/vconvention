import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { testPaymentLedger } from "@/lib/payments/test-payment-ledger";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import {
  ensureTestPaymentApiIsEnabled,
  requireTestPaymentPermission,
} from "@/server/services/test-payment-permission";

export async function GET(
  request: Request,
  context: RouteContext<"/api/test/payments/[paymentId]">,
) {
  try {
    ensureTestPaymentApiIsEnabled();
    const session = await requireSession(request.headers);
    const { paymentId } = await context.params;
    const payment = testPaymentLedger.get(session.user.id, z.uuid().parse(paymentId));
    await requireTestPaymentPermission(session.user.id, payment.hotelId, "view");

    return apiSuccess({ payment });
  } catch (error) {
    return toErrorResponse(error);
  }
}
