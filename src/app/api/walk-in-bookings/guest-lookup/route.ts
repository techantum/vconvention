import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { lookupGuestByPhone } from "@/server/services/walk-in-booking-service";

const guestLookupQuerySchema = z.object({
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, "Valid 10-digit mobile number required."),
  hotelId: z.string().uuid().optional(),
});

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const url = new URL(request.url);
    const parsed = guestLookupQuerySchema.parse({
      phone: url.searchParams.get("phone") ?? "",
      hotelId: url.searchParams.get("hotelId") || undefined,
    });

    const guest = await lookupGuestByPhone(
      session.user.id,
      parsed.phone,
      parsed.hotelId,
    );

    return apiSuccess({
      found: Boolean(guest),
      guest,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
