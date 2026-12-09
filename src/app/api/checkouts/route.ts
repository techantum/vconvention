import { requireSession } from "@/lib/auth/session";
import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import { completeCheckoutSchema, listCheckoutsQuerySchema } from "@/lib/validations/checkouts";
import {
  completeGuestCheckout,
  listCheckoutsWorkspace,
} from "@/server/services/checkout-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const { searchParams } = new URL(request.url);
    const query = listCheckoutsQuerySchema.parse({
      hotelId: searchParams.get("hotelId") ?? "all",
      categoryId: searchParams.get("categoryId") ?? "all",
      inspection: searchParams.get("inspection") ?? "all",
      folioStatus: searchParams.get("folioStatus") ?? "all",
      stayStatus: searchParams.get("stayStatus") ?? "all",
      q: searchParams.get("q") ?? "",
    });
    const result = await listCheckoutsWorkspace(session.user.id, query);
    return apiSuccess(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const body = await parseJsonBody(request);
    const parsed = completeCheckoutSchema.parse(body);
    const result = await completeGuestCheckout(session.user.id, parsed);
    return apiSuccess(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
