import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { pricingIdSchema, pricingStatusSchema, ratePlanPayloadSchema } from "@/lib/validations/room-pricing";
import {
  getAuthorizedRatePlan,
  getAuthorizedRatePlanHistory,
  setAuthorizedRatePlanStatus,
  updateAuthorizedRatePlan,
} from "@/server/services/room-pricing-service";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession(request.headers);
    const { id } = await context.params;
    const planId = pricingIdSchema.parse(id);
    const url = new URL(request.url);
    if (url.searchParams.get("history") === "true") {
      const historyResult = await getAuthorizedRatePlanHistory(session.user.id, planId);
      return apiSuccess(historyResult);
    }
    const ratePlan = await getAuthorizedRatePlan(session.user.id, planId);
    return apiSuccess({ ratePlan });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession(request.headers);
    const { id } = await context.params;
    const planId = pricingIdSchema.parse(id);
    const payload = ratePlanPayloadSchema.parse(await request.json());
    const ratePlan = await updateAuthorizedRatePlan(session.user.id, planId, payload);
    return apiSuccess({ ratePlan });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession(request.headers);
    const { id } = await context.params;
    const planId = pricingIdSchema.parse(id);
    const payload = pricingStatusSchema.parse(await request.json());
    const ratePlan = await setAuthorizedRatePlanStatus(session.user.id, planId, payload.status);
    return apiSuccess({ ratePlan });
  } catch (error) {
    return toErrorResponse(error);
  }
}
