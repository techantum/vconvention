import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { apiSuccess, parseJsonBody, toErrorResponse } from "@/lib/utils/api";
import { quickConnectHotelToChannex } from "@/server/services/ota-channel-service";

const quickConnectSchema = z.object({
  hotelId: z.uuid(),
  channelCode: z.string().trim().min(2).max(16).optional(),
  channelName: z.string().trim().min(2).max(80).optional(),
  commissionPercent: z.coerce.number().min(0).max(100).optional(),
});

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const body = await parseJsonBody(request);
    const parsed = quickConnectSchema.parse(body);
    const result = await quickConnectHotelToChannex(session.user.id, parsed);
    return apiSuccess(result, 201);
  } catch (error) {
    return toErrorResponse(error);
  }
}
