import { hotelIdsForPermission } from "@/lib/permissions/access";
import { AppError } from "@/lib/utils/api";
import { listHotels } from "@/server/repositories/hotel-repository";
import { loadAccessContext } from "@/server/services/access-service";

export async function listAuthorizedHotels(userId: string, status?: "active" | "inactive") {
  const access = await loadAccessContext(userId);
  if (!access) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  }
  if (access.accountStatus !== "active") {
    throw new AppError(403, "ACCOUNT_INACTIVE", "This account cannot access hotels.");
  }

  const scope = hotelIdsForPermission(access, "hotels.view");
  if (scope === "all") return listHotels({ status });
  return listHotels({ status, ids: scope });
}
