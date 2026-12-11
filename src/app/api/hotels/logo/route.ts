import { requireSession } from "@/lib/auth/session";
import { AppError, apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { hotelIdParamSchema } from "@/lib/validations/hotels";
import { uploadHotelLogoFile } from "@/server/services/hotel-service";

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const form = await request.formData();
    const file = form.get("logo");
    if (!(file instanceof File) || file.size === 0) {
      throw new AppError(400, "LOGO_REQUIRED", "Choose a logo file to upload.");
    }

    const rawHotelId = form.get("hotelId");
    const hotelId =
      typeof rawHotelId === "string" && rawHotelId.trim().length > 0
        ? hotelIdParamSchema.parse(rawHotelId.trim())
        : undefined;

    const result = await uploadHotelLogoFile(session.user.id, file, hotelId);
    return apiSuccess(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
