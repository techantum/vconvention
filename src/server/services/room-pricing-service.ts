import {
  hasGlobalPermission,
  hasPermission,
  hotelIdsForPermission,
  type AccessContext,
} from "@/lib/permissions/access";
import { AppError } from "@/lib/utils/api";
import type { RatePlanPayloadInput, RoomPricingQueryInput } from "@/lib/validations/room-pricing";
import {
  findHotelSummaryById,
  findRatePlanById,
  findRoomCategorySummaryById,
  insertRatePlanWithOverlapGuard,
  listRatePlans,
  updateRatePlanStatusWithOverlapGuard,
  updateRatePlanWithOverlapGuard,
} from "@/server/repositories/room-pricing-repository";
import { loadAccessContext } from "@/server/services/access-service";
import { writeAuditLog } from "@/server/services/audit-service";
import { autoSyncHotelChannels } from "@/server/services/ota-channel-service";

async function requireActiveAccess(userId: string): Promise<AccessContext> {
  const access = await loadAccessContext(userId);
  if (!access) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  }
  if (access.accountStatus !== "active") {
    throw new AppError(403, "ACCOUNT_INACTIVE", "This account cannot access room pricing.");
  }
  return access;
}

function canManageHotelPricing(access: AccessContext, hotelId: string): boolean {
  if (access.accountStatus !== "active") return false;
  if (
    hasGlobalPermission(access, "hotels.update") ||
    hasGlobalPermission(access, "room_pricing.update") ||
    hasGlobalPermission(access, "room_categories.update") ||
    hasPermission(access, "hotels.update", hotelId) ||
    hasPermission(access, "room_pricing.update", hotelId) ||
    hasPermission(access, "room_categories.update", hotelId)
  ) {
    return true;
  }

  return access.assignments.some(
    (assignment) =>
      (assignment.hotelId === null && assignment.isGlobalRole) ||
      (assignment.hotelId === hotelId &&
        (assignment.roleKey === "super_admin" || assignment.roleKey === "booking_manager")),
  );
}

function assertCanViewHotel(access: AccessContext, hotelId: string) {
  const scope = hotelIdsForPermission(access, "hotels.view");
  if (scope !== "all" && !scope.includes(hotelId)) {
    throw new AppError(403, "FORBIDDEN", "You do not have access to this property.");
  }
}

function assertCanManageHotel(access: AccessContext, hotelId: string) {
  if (!canManageHotelPricing(access, hotelId)) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to manage room pricing for this property.");
  }
}

export async function listAuthorizedRatePlans(userId: string, query: RoomPricingQueryInput) {
  const access = await requireActiveAccess(userId);
  const scope = hotelIdsForPermission(access, "hotels.view");

  if (query.hotelId && scope !== "all" && !scope.includes(query.hotelId)) {
    throw new AppError(403, "FORBIDDEN", "You do not have access to this property.");
  }

  return listRatePlans({
    hotelIds: scope === "all" ? undefined : scope,
    hotelId: query.hotelId,
    roomCategoryId: query.roomCategoryId,
    status: query.status,
  });
}

export async function getAuthorizedRatePlan(userId: string, id: string) {
  const [access, ratePlan] = await Promise.all([requireActiveAccess(userId), findRatePlanById(id)]);
  if (!ratePlan) {
    throw new AppError(404, "NOT_FOUND", "Rate plan not found.");
  }
  assertCanViewHotel(access, ratePlan.hotelId);
  return ratePlan;
}

export async function createAuthorizedRatePlan(userId: string, input: RatePlanPayloadInput) {
  const [access, hotel, category] = await Promise.all([
    requireActiveAccess(userId),
    findHotelSummaryById(input.hotelId),
    findRoomCategorySummaryById(input.roomCategoryId),
  ]);

  assertCanManageHotel(access, input.hotelId);

  if (!hotel) {
    throw new AppError(404, "HOTEL_NOT_FOUND", "Selected hotel / property does not exist.");
  }
  if (!category || category.hotelId !== input.hotelId) {
    throw new AppError(400, "CATEGORY_MISMATCH", "Selected room category does not belong to the selected property.");
  }

  const result = await insertRatePlanWithOverlapGuard(input, {
    hotelName: hotel.name,
    categoryName: category.name,
    categoryCode: category.code,
    totalRooms: category.totalRooms,
  });

  if (result.conflict) {
    throw new AppError(
      409,
      "OVERLAPPING_RATE_PLAN",
      `Category "${category.name}" already has an active rate plan (${result.conflict.effectiveFrom} to ${result.conflict.effectiveUntil}) for ${hotel.name}.`,
    );
  }

  const created = result.record!;
  await writeAuditLog({
    userId,
    hotelId: created.hotelId,
    action: "room_rate_plan.created",
    entityType: "room_rate_plan",
    entityId: created.id,
    metadata: {
      roomCategoryId: created.roomCategoryId,
      planName: created.planName,
      weekdayRate: created.weekdayRate,
      weekendRate: created.weekendRate,
      corporateRate: created.corporateRate,
      effectiveFrom: created.effectiveFrom,
      effectiveUntil: created.effectiveUntil,
      status: created.status,
    },
  });

  await autoSyncHotelChannels({
    hotelId: created.hotelId,
    triggerEvent: "rate_plan_created_auto_sync",
    triggeredBy: userId,
    includeRates: true,
  });

  return created;
}

export async function updateAuthorizedRatePlan(userId: string, id: string, input: RatePlanPayloadInput) {
  const [access, existing] = await Promise.all([requireActiveAccess(userId), findRatePlanById(id)]);
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Rate plan not found.");
  }

  assertCanManageHotel(access, existing.hotelId);

  if (input.hotelId !== existing.hotelId || input.roomCategoryId !== existing.roomCategoryId) {
    throw new AppError(
      400,
      "IMMUTABLE_ASSOCIATION",
      "Hotel and Room Category cannot be changed when editing an existing rate plan.",
    );
  }

  const result = await updateRatePlanWithOverlapGuard(id, input, {
    hotelName: existing.hotelName,
    categoryName: existing.categoryName,
    categoryCode: existing.categoryCode,
    totalRooms: existing.totalRooms,
  });

  if (result.conflict) {
    throw new AppError(
      409,
      "OVERLAPPING_RATE_PLAN",
      `Category "${existing.categoryName}" already has an active rate plan (${result.conflict.effectiveFrom} to ${result.conflict.effectiveUntil}).`,
    );
  }

  const updated = result.record;
  if (!updated) {
    throw new AppError(404, "NOT_FOUND", "Rate plan not found.");
  }

  await writeAuditLog({
    userId,
    hotelId: updated.hotelId,
    action: "room_rate_plan.updated",
    entityType: "room_rate_plan",
    entityId: updated.id,
    metadata: {
      roomCategoryId: updated.roomCategoryId,
      planName: updated.planName,
      weekdayRate: updated.weekdayRate,
      weekendRate: updated.weekendRate,
      corporateRate: updated.corporateRate,
      effectiveFrom: updated.effectiveFrom,
      effectiveUntil: updated.effectiveUntil,
      status: updated.status,
    },
  });

  await autoSyncHotelChannels({
    hotelId: updated.hotelId,
    triggerEvent: "rate_plan_updated_auto_sync",
    triggeredBy: userId,
    includeRates: true,
  });

  return updated;
}

export async function setAuthorizedRatePlanStatus(userId: string, id: string, status: "active" | "inactive") {
  const [access, existing] = await Promise.all([requireActiveAccess(userId), findRatePlanById(id)]);
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Rate plan not found.");
  }

  assertCanManageHotel(access, existing.hotelId);

  const result = await updateRatePlanStatusWithOverlapGuard(existing, status);
  if (result.conflict) {
    throw new AppError(
      409,
      "OVERLAPPING_RATE_PLAN",
      `Cannot enable: "${existing.categoryName}" already has an active rate plan covering ${result.conflict.effectiveFrom} to ${result.conflict.effectiveUntil}.`,
    );
  }

  const updated = result.record;
  if (!updated) {
    throw new AppError(404, "NOT_FOUND", "Rate plan not found.");
  }

  await writeAuditLog({
    userId,
    hotelId: updated.hotelId,
    action: status === "active" ? "room_rate_plan.enabled" : "room_rate_plan.disabled",
    entityType: "room_rate_plan",
    entityId: updated.id,
    metadata: {
      roomCategoryId: updated.roomCategoryId,
      planName: updated.planName,
      status: updated.status,
    },
  });

  await autoSyncHotelChannels({
    hotelId: updated.hotelId,
    triggerEvent:
      status === "active" ? "rate_plan_enabled_auto_sync" : "rate_plan_disabled_auto_sync",
    triggeredBy: userId,
    includeRates: true,
  });

  return updated;
}
