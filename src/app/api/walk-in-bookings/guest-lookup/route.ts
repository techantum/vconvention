import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { isValidPhoneString, parsePhoneString } from "@/lib/utils/phone";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { lookupGuestByPhone } from "@/server/services/walk-in-booking-service";

const guestLookupQuerySchema = z.object({
  phone: z
    .string()
    .trim()
    .refine((val) => isValidPhoneString(val), "Valid mobile number required.")
    .transform((val) => parsePhoneString(val)?.normalized ?? val),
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
