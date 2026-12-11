import { requireSession } from "@/lib/auth/session";
import { apiSuccess, toErrorResponse } from "@/lib/utils/api";
import {
  getGstInvoiceSettings,
  gstInvoiceSettingsUpdateSchema,
  saveGstInvoiceSettings,
} from "@/server/services/gst-settings-service";
import { requireRoutePermission } from "@/server/services/route-permission";

const GST_SETTINGS_READ_PERMISSIONS = [
  "gst_config.view",
  "invoice_settings.view",
  "payments_gst_invoices.view",
  "invoices.view",
  "invoices.create",
  "walk_in_booking.view",
  "walk_in_booking.create",
  "all_reservations.view",
  "checkouts.view",
  "stay_extensions.view",
] as const;

export async function GET(request: Request) {
  try {
    await requireRoutePermission(request.headers, [...GST_SETTINGS_READ_PERMISSIONS]);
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
