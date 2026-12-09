import { requireSession } from "@/lib/auth/session";
import {
  hasGlobalPermission,
  hasPermission,
  hotelIdsForPermission,
  type AccessContext,
} from "@/lib/permissions/access";
import { AppError } from "@/lib/utils/api";
import { loadAccessContext } from "@/server/services/access-service";

export async function requireRoutePermission(
  headers: Headers,
  permissions: string | string[],
  hotelId?: string | null,
): Promise<{
  session: Awaited<ReturnType<typeof requireSession>>;
  access: AccessContext;
  allowedHotelIds: "all" | string[];
}> {
  const session = await requireSession(headers);
  const access = await loadAccessContext(session.user.id);
  if (!access || access.accountStatus !== "active") {
    throw new AppError(403, "ACCOUNT_INACTIVE", "An active account is required.");
  }

  const candidates = Array.isArray(permissions) ? permissions : [permissions];

  if (hotelId) {
    const allowed = candidates.some((perm) => hasPermission(access, perm, hotelId));
    if (!allowed) {
      throw new AppError(
        403,
        "FORBIDDEN",
        "You do not have permission to perform this action for this hotel.",
      );
    }
    return { session, access, allowedHotelIds: [hotelId] };
  }

  for (const perm of candidates) {
    if (hasGlobalPermission(access, perm)) {
      return { session, access, allowedHotelIds: "all" };
    }
  }

  const scopedIds = new Set<string>();
  for (const perm of candidates) {
    const scope = hotelIdsForPermission(access, perm);
    if (Array.isArray(scope)) {
      for (const id of scope) scopedIds.add(id);
    }
  }

  if (scopedIds.size === 0) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to access this module.");
  }

  return { session, access, allowedHotelIds: [...scopedIds] };
}
