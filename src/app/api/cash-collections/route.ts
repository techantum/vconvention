import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import {
  createPersistedCashCollection,
  listPersistedCashCollections,
} from "@/server/services/payment-service";

const createCashCollectionSchema = z.object({
  hotelId: z.uuid(),
  shift: z.string().trim().min(1).max(80),
  cashierName: z.string().trim().min(1).max(120),
  previousCashierName: z.string().trim().max(120).optional(),
  openingBalance: z.number().min(0).max(100_000_000),
});

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const url = new URL(request.url);
    const hotelId = url.searchParams.get("hotelId");
    const collections = await listPersistedCashCollections(
      session.user.id,
      hotelId && hotelId !== "all" ? z.uuid().parse(hotelId) : null,
    );
    return apiSuccess({ collections });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const body = createCashCollectionSchema.parse(await parseJsonBody(request));
    const result = await createPersistedCashCollection(session.user.id, body);
    return apiSuccess(result, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
