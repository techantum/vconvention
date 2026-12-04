import { requireSession } from "@/lib/auth/session";
import { AppError, apiSuccess, toErrorResponse } from "@/lib/utils/api";
import { saveBrandingFavicon } from "@/server/services/branding-service";

export async function POST(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const form = await request.formData();
    const file = form.get("favicon");
    if (!(file instanceof File) || file.size === 0) {
      throw new AppError(400, "FAVICON_REQUIRED", "Choose a favicon file to upload.");
    }

    const branding = await saveBrandingFavicon(session.user.id, file);
    return apiSuccess({ branding });
  } catch (error) {
    return toErrorResponse(error);
  }
}
