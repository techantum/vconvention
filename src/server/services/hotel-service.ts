import { hasGlobalPermission, hasPermission, hotelIdsForPermission } from "@/lib/permissions/access";
import { AppError } from "@/lib/utils/api";
import type { HotelCreateInput, HotelUpdateInput } from "@/lib/validations/hotels";
import {
  createHotel,
  findHotelByCode,
  findHotelById,
  listHotels,
  updateHotel,
} from "@/server/repositories/hotel-repository";
import { loadAccessContext } from "@/server/services/access-service";
import { writeAuditLog } from "@/server/services/audit-service";

async function requireActiveAccess(userId: string) {
  const access = await loadAccessContext(userId);
  if (!access) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  }
  if (access.accountStatus !== "active") {
    throw new AppError(403, "ACCOUNT_INACTIVE", "This account cannot access hotels.");
  }
  return access;
}

export async function listAuthorizedHotels(userId: string, status?: "active" | "inactive") {
  const access = await requireActiveAccess(userId);
  const scope = hotelIdsForPermission(access, "hotels.view");
  if (scope === "all") return listHotels({ status });
  return listHotels({ status, ids: scope });
}

export async function getAuthorizedHotel(userId: string, hotelId: string) {
  const access = await requireActiveAccess(userId);
  if (!hasPermission(access, "hotels.view", hotelId)) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to view this property.");
  }

  const hotel = await findHotelById(hotelId);
  if (!hotel) {
    throw new AppError(404, "HOTEL_NOT_FOUND", "Property not found.");
  }

  return hotel;
}

export async function createAuthorizedHotel(userId: string, input: HotelCreateInput) {
  const access = await requireActiveAccess(userId);
  if (!hasGlobalPermission(access, "hotels.create")) {
    throw new AppError(403, "FORBIDDEN", "Creating a property requires Super Admin access.");
  }

  const existing = await findHotelByCode(input.code);
  if (existing) {
    throw new AppError(409, "HOTEL_CODE_EXISTS", "A property with this code already exists.");
  }

  const created = await createHotel({
    name: input.name,
    code: input.code,
    email: input.email,
    phone: input.phone ?? null,
    address: input.address ?? null,
    status: input.status,
  });

  await writeAuditLog({
    userId,
    hotelId: created.id,
    action: "hotel.created",
    entityType: "hotel",
    entityId: created.id,
    metadata: { code: created.code, name: created.name, status: created.status },
  });

  return created;
}

export async function updateAuthorizedHotel(userId: string, hotelId: string, input: HotelUpdateInput) {
  const access = await requireActiveAccess(userId);
  if (!hasPermission(access, "hotels.update", hotelId)) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to update this property.");
  }

  const current = await findHotelById(hotelId);
  if (!current) {
    throw new AppError(404, "HOTEL_NOT_FOUND", "Property not found.");
  }

  if (input.code && input.code !== current.code) {
    const duplicate = await findHotelByCode(input.code);
    if (duplicate && duplicate.id !== hotelId) {
      throw new AppError(409, "HOTEL_CODE_EXISTS", "A property with this code already exists.");
    }
  }

  const updated = await updateHotel(hotelId, {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.code !== undefined ? { code: input.code } : {}),
    ...(input.email !== undefined ? { email: input.email } : {}),
    ...(input.phone !== undefined ? { phone: input.phone } : {}),
    ...(input.address !== undefined ? { address: input.address } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
  });

  if (!updated) {
    throw new AppError(404, "HOTEL_NOT_FOUND", "Property not found.");
  }

  await writeAuditLog({
    userId,
    hotelId: updated.id,
    action: input.status !== undefined && Object.keys(input).length === 1 ? "hotel.status_changed" : "hotel.updated",
    entityType: "hotel",
    entityId: updated.id,
    metadata: { code: updated.code, name: updated.name, status: updated.status },
  });

  return updated;
}
