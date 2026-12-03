import { requireSession } from "@/lib/auth/session";
import { brandingUpdateSchema } from "@/lib/validations/branding";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import {
  getBrandingSettings,
  requireBrandingPermission,
  saveBrandingSettings,
} from "@/server/services/branding-service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(request.headers);
    await requireBrandingPermission(session.user.id, "branding.view");
    const branding = await getBrandingSettings();
    return apiSuccess({ branding });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PUT(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const body = brandingUpdateSchema.parse(await request.json());
    const branding = await saveBrandingSettings(session.user.id, body);
    return apiSuccess({ branding });
  } catch (error) {
    return toErrorResponse(error);
  }
}
