import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import { createPersistedPayment, listPersistedPayments } from "@/server/services/payment-service";

const createPaymentSchema = z.object({
  hotelId: z.uuid(),
  bookingCode: z.string().trim().max(120).optional(),
  guestName: z.string().trim().max(120).optional(),
  paymentType: z.enum(["payment", "edc"]).default("payment"),
  paymentCategory: z.enum(["online", "offline"]).default("online"),
  method: z.enum(["upi", "debit_card", "credit_card", "card", "cash"]),
  flow: z.enum(["terminal", "remote", "counter"]).default("terminal"),
  amount: z.number().positive().max(100_000_000),
  gstApplicable: z.boolean().default(true),
  gstRate: z.number().min(0).max(100).optional(),
  gstAmount: z.number().min(0).max(100_000_000).optional(),
  taxExemptionReason: z.string().trim().max(240).optional().nullable(),
  status: z.enum(["pending", "succeeded", "failed", "cancelled"]).default("succeeded"),
  provider: z.string().trim().max(80).optional(),
  providerReference: z.string().trim().max(120).optional(),
  retrievalReferenceNumber: z.string().trim().max(120).optional(),
  idempotencyKey: z.string().trim().min(8).max(120),
  failureReason: z.string().trim().max(300).optional(),
  receivedBy: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(500).optional(),
});

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const url = new URL(request.url);
    const hotelId = url.searchParams.get("hotelId");
    const bookingCode = url.searchParams.get("bookingCode");
    const payments = await listPersistedPayments(
      session.user.id,
      hotelId && hotelId !== "all" ? z.uuid().parse(hotelId) : null,
      bookingCode,
    );
    return apiSuccess({ payments });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const body = createPaymentSchema.parse(await parseJsonBody(request));
    const payment = await createPersistedPayment(session.user.id, body);
    return apiSuccess({ payment }, payment.deduplicated ? 200 : 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
