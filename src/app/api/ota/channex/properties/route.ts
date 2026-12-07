import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import {
  listChannexPropertiesForUser,
  provisionChannexPropertyForHotel,
} from "@/server/services/ota-channel-service";

const createPropertySchema = z.object({
  hotelId: z.uuid(),
});

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const result = await listChannexPropertiesForUser(session.user.id);
    return apiSuccess(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const body = await parseJsonBody(request);
    const parsed = createPropertySchema.parse(body);
    const result = await provisionChannexPropertyForHotel(session.user.id, parsed.hotelId);
    return apiSuccess(result, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
