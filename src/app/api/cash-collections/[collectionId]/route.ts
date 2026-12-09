import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { verifyPersistedCashCollection } from "@/server/services/payment-service";

const verifySchema = z.object({
  closingBalance: z.number().min(0).max(100_000_000).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ collectionId: string }> },
) {
  try {
    const session = await requireSession(request.headers);
    const { collectionId } = await context.params;
    const validId = z.uuid().parse(collectionId);
    const rawBody = await request.json().catch(() => ({}));
    const body = verifySchema.parse(rawBody ?? {});
    const collection = await verifyPersistedCashCollection(
      session.user.id,
      validId,
      body.closingBalance,
    );
    return apiSuccess({ collection });
  } catch (error) {
    return toErrorResponse(error);
  }
}
