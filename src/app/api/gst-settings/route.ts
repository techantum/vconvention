import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import {
  getGstInvoiceSettings,
  gstInvoiceSettingsUpdateSchema,
  saveGstInvoiceSettings,
} from "@/server/services/gst-settings-service";

export async function GET(request: Request) {
  try {
    await requireSession(request.headers);
    const settings = await getGstInvoiceSettings();
    return apiSuccess({ settings });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PUT(request: Request) {
  try {
    const session = await requireSession(request.headers);
    const body = gstInvoiceSettingsUpdateSchema.parse(await request.json());
    const settings = await saveGstInvoiceSettings(session.user.id, body);
    return apiSuccess({ settings });
  } catch (error) {
    return toErrorResponse(error);
  }
}
