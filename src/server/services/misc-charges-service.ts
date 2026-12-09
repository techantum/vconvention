import {
  hasGlobalPermission,
  hasPermission,
  type AccessContext,
} from "@/lib/permissions/access";
import { AppError } from "@/lib/utils/api";
import { loadAccessContext } from "@/server/services/access-service";

/**
 * Load and validate active access context for miscellaneous charges.
 */
export async function requireMiscChargesAccess(userId: string): Promise<AccessContext> {
  const access = await loadAccessContext(userId);
  if (!access) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  }
  if (access.accountStatus !== "active") {
    throw new AppError(403, "ACCOUNT_INACTIVE", "This account cannot access miscellaneous charges.");
  }
  return access;
}

/**
 * Resolve hotel IDs the user can view for miscellaneous charges ("all" for global roles).
 */
export function allowedMiscChargeHotels(access: AccessContext): "all" | string[] {
  if (
    hasGlobalPermission(access, "misc_charges.view") ||
    hasGlobalPermission(access, "hotels.view") ||
    access.assignments.some((a) => a.hotelId === null && a.isGlobalRole)
  ) {
    return "all";
  }

  const ids = new Set<string>();
  for (const assignment of access.assignments) {
    if (!assignment.hotelId) continue;
    if (
      assignment.roleKey === "super_admin" ||
      assignment.roleKey === "booking_manager" ||
      hasPermission(access, "misc_charges.view", assignment.hotelId) ||
      hasPermission(access, "misc_charges.create", assignment.hotelId) ||
      hasPermission(access, "misc_charges.update", assignment.hotelId) ||
      hasPermission(access, "hotels.view", assignment.hotelId)
    ) {
      ids.add(assignment.hotelId);
    }
  }
  return [...ids];
}

/**
 * Ensure the user (Super Admin or Booking Manager for that property) can create or edit misc charges.
 */
export function assertCanManageMiscCharges(access: AccessContext, hotelId: string): void {
  if (
    hasGlobalPermission(access, "misc_charges.create") ||
    hasGlobalPermission(access, "misc_charges.update") ||
    hasPermission(access, "misc_charges.create", hotelId) ||
    hasPermission(access, "misc_charges.update", hotelId) ||
    access.assignments.some(
      (a) =>
        (a.hotelId === null && a.isGlobalRole) ||
        (a.hotelId === hotelId && (a.roleKey === "super_admin" || a.roleKey === "booking_manager")),
    )
  ) {
    return;
  }

  throw new AppError(
    403,
    "FORBIDDEN",
    "You do not have permission to manage miscellaneous charges for this property.",
  );
}
