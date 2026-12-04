import { requireSession } from "@/lib/auth/session";
import { AppError, apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { uploadHotelLogoFile } from "@/server/services/hotel-service";

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const form = await request.formData();
    const file = form.get("logo");
    if (!(file instanceof File) || file.size === 0) {
      throw new AppError(400, "LOGO_REQUIRED", "Choose a logo file to upload.");
    }

    const logoUrl = await uploadHotelLogoFile(session.user.id, file);
    return apiSuccess({ logoUrl });
  } catch (error) {
    return toErrorResponse(error);
  }
}
