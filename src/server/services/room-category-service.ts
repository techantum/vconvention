import {
  hasGlobalPermission,
  hasPermission,
  hotelIdsForPermission,
  type AccessContext,
} from "@/lib/permissions/access";
import { AppError } from "@/lib/utils/api";
import type { RoomCategoryPayloadInput, RoomCategoryQueryInput } from "@/lib/validations/room-categories";
import {
  findHotelById,
  findRoomCategoryByHotelAndCode,
  findRoomCategoryById,
  insertRoomCategory,
  listRoomCategories,
  updateRoomCategoryById,
  updateRoomCategoryStatusById,
} from "@/server/repositories/room-category-repository";
import { loadAccessContext } from "@/server/services/access-service";
import { writeAuditLog } from "@/server/services/audit-service";
import { autoSyncHotelChannels } from "@/server/services/ota-channel-service";

async function requireActiveAccess(userId: string): Promise<AccessContext> {
  const access = await loadAccessContext(userId);
  if (!access) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  }
  if (access.accountStatus !== "active") {
    throw new AppError(403, "ACCOUNT_INACTIVE", "This account cannot access room categories.");
  }
  return access;
}

function canManageHotelCategories(access: AccessContext, hotelId: string): boolean {
  if (access.accountStatus !== "active") return false;
  if (
    hasGlobalPermission(access, "hotels.update") ||
    hasGlobalPermission(access, "room_categories.update") ||
    hasPermission(access, "hotels.update", hotelId) ||
    hasPermission(access, "room_categories.update", hotelId)
  ) {
    return true;
  }

  return false;
}

function assertCanManageHotel(access: AccessContext, hotelId: string) {
  if (!canManageHotelCategories(access, hotelId)) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to manage room categories for this property.");
  }
}

export async function listAuthorizedRoomCategories(userId: string, query: RoomCategoryQueryInput) {
  const access = await requireActiveAccess(userId);
  const scope = hotelIdsForPermission(access, "hotels.view");

  if (query.hotelId) {
    if (scope !== "all" && !scope.includes(query.hotelId)) {
      throw new AppError(403, "FORBIDDEN", "You do not have access to this property.");
    }
    return listRoomCategories({ hotelIds: [query.hotelId], status: query.status });
  }

  if (scope === "all") {
    return listRoomCategories({ status: query.status });
  }
  return listRoomCategories({ hotelIds: scope, status: query.status });
}

export async function getAuthorizedRoomCategory(userId: string, id: string) {
  const [access, category] = await Promise.all([
    requireActiveAccess(userId),
    findRoomCategoryById(id),
  ]);
  if (!category) {
    throw new AppError(404, "NOT_FOUND", "Room category not found.");
  }

  if (!hasPermission(access, "hotels.view", category.hotelId)) {
    throw new AppError(403, "FORBIDDEN", "You do not have access to this room category.");
  }

  return category;
}

export async function createAuthorizedRoomCategory(userId: string, input: RoomCategoryPayloadInput) {
  const [access, hotel, duplicate] = await Promise.all([
    requireActiveAccess(userId),
    findHotelById(input.hotelId),
    findRoomCategoryByHotelAndCode(input.hotelId, input.code),
  ]);
  assertCanManageHotel(access, input.hotelId);

  if (!hotel) {
    throw new AppError(404, "HOTEL_NOT_FOUND", "Selected property does not exist.");
  }

  if (duplicate) {
    throw new AppError(
      409,
      "DUPLICATE_CATEGORY_CODE",
      `Category code "${input.code}" already exists for ${hotel.name}.`,
    );
  }

  const created = await insertRoomCategory(input, hotel.name);

  await writeAuditLog({
    userId,
    hotelId: created.hotelId,
    action: "room_category.created",
    entityType: "room_category",
    entityId: created.id,
    metadata: {
      code: created.code,
      name: created.name,
      baseRate: created.baseRate,
      status: created.status,
    },
  });

  return created;
}

export async function updateAuthorizedRoomCategory(userId: string, id: string, input: RoomCategoryPayloadInput) {
  const [access, existing, hotel, duplicate] = await Promise.all([
    requireActiveAccess(userId),
    findRoomCategoryById(id),
    findHotelById(input.hotelId),
    findRoomCategoryByHotelAndCode(input.hotelId, input.code, id),
  ]);
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Room category not found.");
  }

  assertCanManageHotel(access, existing.hotelId);
  assertCanManageHotel(access, input.hotelId);

  if (!hotel) {
    throw new AppError(404, "HOTEL_NOT_FOUND", "Selected property does not exist.");
  }

  if (duplicate) {
    throw new AppError(
      409,
      "DUPLICATE_CATEGORY_CODE",
      `Category code "${input.code}" already exists for ${hotel.name}.`,
    );
  }

  const updated = await updateRoomCategoryById(id, input, hotel.name);
  if (!updated) {
    throw new AppError(404, "NOT_FOUND", "Room category not found.");
  }

  await writeAuditLog({
    userId,
    hotelId: updated.hotelId,
    action: "room_category.updated",
    entityType: "room_category",
    entityId: updated.id,
    metadata: {
      code: updated.code,
      name: updated.name,
      baseRate: updated.baseRate,
      status: updated.status,
    },
  });

  await autoSyncHotelChannels({
    hotelId: updated.hotelId,
    triggerEvent: "room_category_updated_auto_sync",
    triggeredBy: userId,
    includeRates: true,
  }).catch(() => undefined);

  return updated;
}

export async function setAuthorizedRoomCategoryStatus(
  userId: string,
  id: string,
  status: "active" | "inactive",
) {
  const [access, existing] = await Promise.all([
    requireActiveAccess(userId),
    findRoomCategoryById(id),
  ]);
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Room category not found.");
  }

  assertCanManageHotel(access, existing.hotelId);

  const updated = await updateRoomCategoryStatusById(id, status, existing.hotelName);
  if (!updated) {
    throw new AppError(404, "NOT_FOUND", "Room category not found.");
  }

  await writeAuditLog({
    userId,
    hotelId: updated.hotelId,
    action: status === "active" ? "room_category.enabled" : "room_category.disabled",
    entityType: "room_category",
    entityId: updated.id,
    metadata: {
      code: updated.code,
      name: updated.name,
      status: updated.status,
    },
  });

  await autoSyncHotelChannels({
    hotelId: updated.hotelId,
    triggerEvent: "room_category_status_auto_sync",
    triggeredBy: userId,
    includeRates: true,
  }).catch(() => undefined);

  return updated;
}
