import { hasPermission } from "@/lib/permissions/access";
import { loadAccessContext } from "@/server/services/access-service";
import { AppError } from "@/lib/utils/api";

export function ensureTestPaymentApiIsEnabled() {
  if (process.env.NODE_ENV === "production") {
    throw new AppError(404, "NOT_FOUND", "Test payment API is not available.");
  }
}

export async function requireTestPaymentPermission(
  userId: string,
  hotelId: string,
  action: "view" | "create" | "update",
) {
  const access = await loadAccessContext(userId);
  if (!access || !hasPermission(access, `payments_gst_invoices.${action}`, hotelId)) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to access test payments.");
  }
}
