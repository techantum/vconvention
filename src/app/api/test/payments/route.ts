import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { EDC_PAYMENT_FLOWS, EDC_PAYMENT_METHODS } from "@/lib/payments/edc-adapter";
import { testPaymentLedger } from "@/lib/payments/test-payment-ledger";
import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import {
  ensureTestPaymentApiIsEnabled,
  requireTestPaymentPermission,
} from "@/server/services/test-payment-permission";

const createTestPaymentSchema = z
  .object({
    hotelId: z.uuid(),
    bookingReference: z.string().trim().max(120).optional(),
    paymentType: z.enum(["payment", "edc"]),
    amountMinorUnits: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    currency: z.literal("INR").default("INR"),
    method: z.enum(EDC_PAYMENT_METHODS),
    flow: z.enum(EDC_PAYMENT_FLOWS),
    paymentReference: z.string().trim().max(120).optional(),
    receivedBy: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(500).optional(),
    idempotencyKey: z.string().trim().min(8).max(100),
    outcome: z.enum(["pending", "succeeded", "failed", "cancelled"]).default("succeeded"),
  })
  .strict();

export async function POST(request: Request) {
  try {
    ensureTestPaymentApiIsEnabled();
    const session = await requireSession(request.headers);
    const body = createTestPaymentSchema.parse(await parseJsonBody(request));
    await requireTestPaymentPermission(session.user.id, body.hotelId, "create");

    return apiSuccess({ payment: testPaymentLedger.create(session.user.id, body) }, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
