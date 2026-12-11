import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  hotels,
  otaReservations,
  otaSyncLogs,
  roomAllocations,
  roomAssetsAmenities,
  roomBlocks,
  rooms,
  roomStatusHistory,
} from "@/lib/db/domain-schema";
import {
  hasGlobalPermission,
  hasPermission,
  hotelIdsForPermission,
  type AccessContext,
} from "@/lib/permissions/access";
import {
  addDaysIso,
  blockOverlapsStay,
  blocksOverlap,
  computeRoomAvailabilityState,
  isDateWithinInclusiveRange,
  isValidStatusTransition,
  statusTransitionRequiresReason,
  staysOverlap,
  todayIsoDate,
  type AllocationSource,
  type RoomAvailabilityState,
  type RoomBlockReason,
  type RoomStatus,
} from "@/lib/rooms/rules";
import { AppError } from "@/lib/utils/api";
import { listHotels } from "@/server/repositories/hotel-repository";
import { listServiceAssignments } from "@/server/repositories/service-assignment-repository";
import {
  expireStaleRoomBlocks,
  findBlockById,
  findCategoryById,
  findOtaSyncLogById,
  findRoomById,
  listActiveAllocationsForHotels,
  listAllocationsForRoom,
  listBlocksForHotels,
  listBlocksForRoom,
  listCategoriesByHotels,
  listOtaSyncLogsForHotels,
  listRoomsWithFilters,
  listRoomStatusSummary,
  listStatusHistoryForRoom,
  lockRoomRow,
} from "@/server/repositories/room-repository";
import { loadAccessContext } from "@/server/services/access-service";
import { writeAuditLog } from "@/server/services/audit-service";
import { assertCategoryCapacityForNewBooking } from "@/server/services/category-capacity-guard";
import {
  resolveOtaConflictAndResync,
  triggerOtaAvailabilityRecalculation,
} from "@/server/services/ota-sync-service";

async function requireActiveAccess(userId: string): Promise<AccessContext> {
  const access = await loadAccessContext(userId);
  if (!access) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  }
  if (access.accountStatus !== "active") {
    throw new AppError(403, "ACCOUNT_INACTIVE", "This account is not active.");
  }
  return access;
}

function assertHotelPermission(access: AccessContext, permission: string, hotelId: string) {
  if (!hasPermission(access, permission, hotelId)) {
    throw new AppError(
      403,
      "FORBIDDEN",
      `You do not have permission (${permission}) for this hotel organisation.`,
    );
  }
}

async function resolveScopedHotelIds(
  access: AccessContext,
  permission: string,
  requestedHotelId?: string,
): Promise<string[]> {
  const scope = hotelIdsForPermission(access, permission);

  if (requestedHotelId) {
    assertHotelPermission(access, permission, requestedHotelId);
    const matching = await listHotels({ ids: [requestedHotelId] });
    if (matching.length === 0) {
      throw new AppError(404, "HOTEL_NOT_FOUND", "Hotel organisation not found.");
    }
    return [requestedHotelId];
  }

  if (scope === "all") {
    const all = await listHotels({});
    return all.map((h) => h.id);
  }

  return scope;
}

export async function listAuthorizedRoomCategories(
  userId: string,
  options?: { hotelId?: string; activeOnly?: boolean },
) {
  const access = await requireActiveAccess(userId);
  const hotelIds = await resolveScopedHotelIds(access, "room_categories.view", options?.hotelId);
  return listCategoriesByHotels(hotelIds, options?.activeOnly ?? false);
}

export async function getRoomInventoryDashboardData(
  userId: string,
  filters: {
    hotelId?: string;
    categoryId?: string;
    floor?: string;
    status?: RoomStatus;
    q?: string;
  },
) {
  const access = await requireActiveAccess(userId);
  const isSuperAdmin = hasGlobalPermission(access, "rooms.view");
  const authorizedHotels = await (async () => {
    const scope = hotelIdsForPermission(access, "rooms.view");
    if (scope === "all") return listHotels({});
    return listHotels({ ids: scope });
  })();

  const selectedHotelIds = await resolveScopedHotelIds(access, "rooms.view", filters.hotelId);
  await expireStaleRoomBlocks(todayIsoDate(), selectedHotelIds);

  const [roomRows, summary, categories, activeBlocks] = await Promise.all([
    listRoomsWithFilters({
      hotelIds: selectedHotelIds,
      categoryId: filters.categoryId,
      floor: filters.floor,
      status: filters.status,
      q: filters.q,
    }),
    listRoomStatusSummary(selectedHotelIds),
    listCategoriesByHotels(selectedHotelIds, false),
    listBlocksForHotels(selectedHotelIds, { status: "active" }),
  ]);

  const activeBlocksByRoom = new Map<string, typeof activeBlocks>();
  for (const block of activeBlocks) {
    const list = activeBlocksByRoom.get(block.roomId) ?? [];
    list.push(block);
    activeBlocksByRoom.set(block.roomId, list);
  }

  const enrichedRooms = roomRows.map((room) => ({
    ...room,
    activeBlocks: activeBlocksByRoom.get(room.id) ?? [],
  }));

  return {
    isSuperAdmin,
    hotels: authorizedHotels,
    selectedHotelId: filters.hotelId ?? (selectedHotelIds.length === 1 ? selectedHotelIds[0] : null),
    summary,
    categories,
    rooms: enrichedRooms,
    permissions: {
      canCreateRoom:
        selectedHotelIds.length > 0 &&
        selectedHotelIds.every((id) => hasPermission(access, "rooms.create", id)),
      canUpdateRoom:
        selectedHotelIds.length > 0 &&
        selectedHotelIds.every((id) => hasPermission(access, "rooms.update", id)),
      canManageBlocks:
        selectedHotelIds.length > 0 &&
        selectedHotelIds.every((id) => hasPermission(access, "room_blocks.create", id)),
    },
  };
}

export async function createRoom(
  userId: string,
  input: {
    hotelId: string;
    categoryId: string;
    roomNumber: string;
    floor: string;
    location?: string | null;
    description?: string | null;
    status: RoomStatus;
    housekeepingStatus?: string | null;
    amenitiesSummary?: string[];
  },
) {
  const access = await requireActiveAccess(userId);
  assertHotelPermission(access, "rooms.create", input.hotelId);

  const created = await db.transaction(async (tx) => {
    const [hotel] = await tx
      .select({ id: hotels.id, status: hotels.status })
      .from(hotels)
      .where(eq(hotels.id, input.hotelId))
      .limit(1);
    if (!hotel) {
      throw new AppError(404, "HOTEL_NOT_FOUND", "Selected hotel organisation does not exist.");
    }

    const category = await findCategoryById(input.categoryId, tx);
    if (!category) {
      throw new AppError(404, "CATEGORY_NOT_FOUND", "Selected room category does not exist.");
    }
    if (category.hotelId !== input.hotelId) {
      throw new AppError(
        400,
        "CATEGORY_HOTEL_MISMATCH",
        "Selected room category does not belong to the chosen hotel organisation.",
      );
    }
    if (category.status !== "active") {
      throw new AppError(
        400,
        "CATEGORY_INACTIVE",
        "Cannot assign a room to an inactive room category.",
      );
    }

    const existing = await tx
      .select({ id: rooms.id })
      .from(rooms)
      .where(and(eq(rooms.hotelId, input.hotelId), eq(rooms.roomNumber, input.roomNumber)))
      .limit(1);

    if (existing.length > 0) {
      throw new AppError(
        409,
        "DUPLICATE_ROOM_NUMBER",
        `Room number "${input.roomNumber}" already exists in this hotel.`,
      );
    }

    const categoryKey = category.name.trim().toLowerCase();
    const activeCatalogItems = await tx
      .select({
        hotelId: roomAssetsAmenities.hotelId,
        name: roomAssetsAmenities.name,
        roomCategories: roomAssetsAmenities.roomCategories,
      })
      .from(roomAssetsAmenities)
      .where(eq(roomAssetsAmenities.isActive, true));

    const categoryAssignedNames = activeCatalogItems
      .filter(
        (item) =>
          (item.hotelId === null || item.hotelId === input.hotelId) &&
          Array.isArray(item.roomCategories) &&
          item.roomCategories.some((cat) => cat.trim().toLowerCase() === categoryKey),
      )
      .map((item) => item.name);

    const resolvedAmenitiesSummary =
      input.amenitiesSummary && input.amenitiesSummary.length > 0
        ? input.amenitiesSummary
        : categoryAssignedNames;

    const [inserted] = await tx
      .insert(rooms)
      .values({
        hotelId: input.hotelId,
        categoryId: input.categoryId,
        roomNumber: input.roomNumber,
        floor: input.floor,
        location: input.location ?? null,
        description: input.description ?? null,
        status: input.status,
        housekeepingStatus: input.housekeepingStatus ?? null,
        amenitiesSummary: resolvedAmenitiesSummary,
        createdBy: userId,
      })
      .returning();

    await tx.insert(roomStatusHistory).values({
      hotelId: input.hotelId,
      roomId: inserted.id,
      previousStatus: null,
      newStatus: input.status,
      changedBy: userId,
      reason: "Room created",
      source: "room_create",
    });

    return inserted;
  });

  await writeAuditLog({
    userId,
    hotelId: created.hotelId,
    action: "rooms.create",
    entityType: "room",
    entityId: created.id,
    metadata: {
      roomNumber: created.roomNumber,
      categoryId: created.categoryId,
      floor: created.floor,
      status: created.status,
    },
  });

  await triggerOtaAvailabilityRecalculation({
    hotelId: created.hotelId,
    triggerEvent: "room_created",
    affectedCategoryId: created.categoryId,
    affectedRoomId: created.id,
    triggeredBy: userId,
  });

  return findRoomById(created.id);
}

export async function getRoomDetails(userId: string, roomId: string) {
  const access = await requireActiveAccess(userId);
  const room = await findRoomById(roomId);
  if (!room) {
    throw new AppError(404, "ROOM_NOT_FOUND", "Room not found.");
  }

  assertHotelPermission(access, "rooms.view", room.hotelId);

  const [statusHistory, blocks, allocations, syncLogs] = await Promise.all([
    listStatusHistoryForRoom(room.id, 50),
    listBlocksForRoom(room.id),
    listAllocationsForRoom(room.id),
    listOtaSyncLogsForHotels([room.hotelId], 15),
  ]);

  return {
    room,
    statusHistory,
    blocks,
    allocations,
    otaSyncLogs: syncLogs.filter(
      (l) => l.affectedRoomId === room.id || l.affectedCategoryId === room.categoryId,
    ),
  };
}

export async function updateRoomDetails(
  userId: string,
  roomId: string,
  input: {
    categoryId?: string;
    roomNumber?: string;
    floor?: string;
    location?: string | null;
    description?: string | null;
    isActive?: boolean;
    housekeepingStatus?: string | null;
    amenitiesSummary?: string[];
  },
) {
  const access = await requireActiveAccess(userId);
  const current = await findRoomById(roomId);
  if (!current) {
    throw new AppError(404, "ROOM_NOT_FOUND", "Room not found.");
  }
  assertHotelPermission(access, "rooms.update", current.hotelId);

  const updated = await db.transaction(async (tx) => {
    const locked = await lockRoomRow(roomId, tx);
    if (!locked) {
      throw new AppError(404, "ROOM_NOT_FOUND", "Room not found.");
    }

    if (input.categoryId && input.categoryId !== locked.category_id) {
      const category = await findCategoryById(input.categoryId, tx);
      if (!category) {
        throw new AppError(404, "CATEGORY_NOT_FOUND", "Selected room category does not exist.");
      }
      if (category.hotelId !== locked.hotel_id) {
        throw new AppError(
          400,
          "CATEGORY_HOTEL_MISMATCH",
          "Selected room category does not belong to this hotel organisation.",
        );
      }
      if (category.status !== "active") {
        throw new AppError(
          400,
          "CATEGORY_INACTIVE",
          "Cannot assign a room to an inactive room category.",
        );
      }
    }

    if (input.roomNumber && input.roomNumber !== locked.room_number) {
      const duplicate = await tx
        .select({ id: rooms.id })
        .from(rooms)
        .where(and(eq(rooms.hotelId, locked.hotel_id), eq(rooms.roomNumber, input.roomNumber)))
        .limit(1);
      if (duplicate.length > 0) {
        throw new AppError(
          409,
          "DUPLICATE_ROOM_NUMBER",
          `Room number "${input.roomNumber}" already exists in this hotel.`,
        );
      }
    }

    if (input.isActive === false && (locked.status === "occupied" || locked.status === "reserved")) {
      throw new AppError(
        409,
        "ROOM_IN_USE",
        `Cannot disable room ${locked.room_number} while it is ${locked.status}.`,
      );
    }

    const patch: Partial<typeof rooms.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (input.categoryId !== undefined) patch.categoryId = input.categoryId;
    if (input.roomNumber !== undefined) patch.roomNumber = input.roomNumber;
    if (input.floor !== undefined) patch.floor = input.floor;
    if (input.location !== undefined) patch.location = input.location;
    if (input.description !== undefined) patch.description = input.description;
    if (input.isActive !== undefined) patch.isActive = input.isActive;
    if (input.housekeepingStatus !== undefined) patch.housekeepingStatus = input.housekeepingStatus;
    if (input.amenitiesSummary !== undefined) patch.amenitiesSummary = input.amenitiesSummary;

    const [row] = await tx.update(rooms).set(patch).where(eq(rooms.id, roomId)).returning();
    return row;
  });

  await writeAuditLog({
    userId,
    hotelId: updated.hotelId,
    action: "rooms.update",
    entityType: "room",
    entityId: updated.id,
    metadata: {
      roomNumber: updated.roomNumber,
      categoryId: updated.categoryId,
      floor: updated.floor,
      isActive: updated.isActive,
    },
  });

  await triggerOtaAvailabilityRecalculation({
    hotelId: updated.hotelId,
    triggerEvent: "room_updated",
    affectedCategoryId: updated.categoryId,
    affectedRoomId: updated.id,
    triggeredBy: userId,
  });

  return findRoomById(updated.id);
}

export async function changeRoomStatus(
  userId: string,
  roomId: string,
  input: { status: RoomStatus; housekeepingStatus?: string | null; reason?: string | null },
) {
  const access = await requireActiveAccess(userId);
  const current = await findRoomById(roomId);
  if (!current) {
    throw new AppError(404, "ROOM_NOT_FOUND", "Room not found.");
  }
  assertHotelPermission(access, "rooms.update", current.hotelId);

  const result = await db.transaction(async (tx) => {
    const locked = await lockRoomRow(roomId, tx);
    if (!locked) {
      throw new AppError(404, "ROOM_NOT_FOUND", "Room not found.");
    }

    if (!isValidStatusTransition(locked.status, input.status)) {
      throw new AppError(
        400,
        "INVALID_STATUS_TRANSITION",
        `Cannot transition room ${locked.room_number} from "${locked.status}" to "${input.status}".`,
      );
    }

    if (statusTransitionRequiresReason(locked.status, input.status) && !input.reason) {
      throw new AppError(
        400,
        "REASON_REQUIRED",
        `A reason is required when changing status from "${locked.status}" to "${input.status}".`,
      );
    }

    const defaultHousekeeping =
      input.status === "cleaning"
        ? "Dirty / Turnover Pending"
        : input.status === "maintenance"
          ? "Under Maintenance"
          : "Clean & Inspected";

    const [updated] = await tx
      .update(rooms)
      .set({
        status: input.status,
        housekeepingStatus: input.housekeepingStatus ?? defaultHousekeeping,
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, roomId))
      .returning();

    const [historyEntry] = await tx
      .insert(roomStatusHistory)
      .values({
        hotelId: locked.hotel_id,
        roomId: locked.id,
        previousStatus: locked.status,
        newStatus: input.status,
        changedBy: userId,
        reason: input.reason ?? null,
        source: "manual",
      })
      .returning();

    return { updated, historyEntry, previousStatus: locked.status };
  });

  await writeAuditLog({
    userId,
    hotelId: result.updated.hotelId,
    action: "rooms.status_change",
    entityType: "room",
    entityId: result.updated.id,
    metadata: {
      previousStatus: result.previousStatus,
      newStatus: result.updated.status,
      reason: input.reason ?? null,
    },
  });

  await triggerOtaAvailabilityRecalculation({
    hotelId: result.updated.hotelId,
    triggerEvent: `room_status_${result.updated.status}`,
    affectedCategoryId: result.updated.categoryId,
    affectedRoomId: result.updated.id,
    triggeredBy: userId,
  });

  const room = await findRoomById(result.updated.id);
  return { room, historyEntry: result.historyEntry };
}

export async function listAuthorizedRoomBlocks(
  userId: string,
  options?: { hotelId?: string; status?: "active" | "released" | "expired"; roomId?: string },
) {
  const access = await requireActiveAccess(userId);
  const hotelIds = await resolveScopedHotelIds(access, "room_blocks.view", options?.hotelId);
  await expireStaleRoomBlocks(todayIsoDate(), hotelIds);
  return listBlocksForHotels(hotelIds, {
    status: options?.status,
    roomId: options?.roomId,
  });
}

export async function createRoomBlock(
  userId: string,
  input: {
    hotelId: string;
    roomId: string;
    reason: RoomBlockReason;
    startDate: string;
    endDate: string;
    remarks?: string | null;
  },
) {
  const access = await requireActiveAccess(userId);
  assertHotelPermission(access, "room_blocks.create", input.hotelId);

  const created = await db.transaction(async (tx) => {
    const locked = await lockRoomRow(input.roomId, tx);
    if (!locked) {
      throw new AppError(404, "ROOM_NOT_FOUND", "Room not found.");
    }
    if (locked.hotel_id !== input.hotelId) {
      throw new AppError(
        403,
        "HOTEL_MISMATCH",
        "Room does not belong to the selected hotel organisation.",
      );
    }

    // 1. Prevent conflicting active blocks
    const existingBlocks = await tx
      .select()
      .from(roomBlocks)
      .where(and(eq(roomBlocks.roomId, input.roomId), eq(roomBlocks.status, "active")));

    const overlappingBlock = existingBlocks.find((b) =>
      blocksOverlap(b.startDate, b.endDate, input.startDate, input.endDate),
    );
    if (overlappingBlock) {
      throw new AppError(
        409,
        "CONFLICTING_BLOCK",
        `Room ${locked.room_number} already has an active block (${overlappingBlock.startDate} to ${overlappingBlock.endDate}).`,
      );
    }

    // 2. Validate existing confirmed/checked-in reservations
    const existingAllocations = await tx
      .select()
      .from(roomAllocations)
      .where(
        and(
          eq(roomAllocations.roomId, input.roomId),
          inArray(roomAllocations.status, ["confirmed", "checked_in"]),
        ),
      );

    const conflictingReservation = existingAllocations.find((a) =>
      blockOverlapsStay(input.startDate, input.endDate, a.checkInDate, a.checkOutDate),
    );
    if (conflictingReservation) {
      throw new AppError(
        409,
        "RESERVATION_CONFLICT",
        `Cannot block Room ${locked.room_number}: conflicts with reservation ${conflictingReservation.reservationCode} (${conflictingReservation.checkInDate} to ${conflictingReservation.checkOutDate}).`,
      );
    }

    const [block] = await tx
      .insert(roomBlocks)
      .values({
        hotelId: input.hotelId,
        roomId: input.roomId,
        reason: input.reason,
        startDate: input.startDate,
        endDate: input.endDate,
        remarks: input.remarks ?? null,
        status: "active",
        createdBy: userId,
      })
      .returning();

    // If the block is active today and room is not already in maintenance, update room status & log history
    const today = todayIsoDate();
    if (
      isDateWithinInclusiveRange(today, input.startDate, input.endDate) &&
      locked.status !== "maintenance"
    ) {
      await tx
        .update(rooms)
        .set({ status: "maintenance", updatedAt: new Date() })
        .where(eq(rooms.id, locked.id));

      await tx.insert(roomStatusHistory).values({
        hotelId: locked.hotel_id,
        roomId: locked.id,
        previousStatus: locked.status,
        newStatus: "maintenance",
        changedBy: userId,
        reason: `Room blocked (${input.reason}): ${input.startDate} to ${input.endDate}`,
        source: "room_block",
      });
    }

    return { block, categoryId: locked.category_id, roomNumber: locked.room_number };
  });

  await writeAuditLog({
    userId,
    hotelId: input.hotelId,
    action: "room_blocks.create",
    entityType: "room_block",
    entityId: created.block.id,
    metadata: {
      roomId: input.roomId,
      roomNumber: created.roomNumber,
      reason: input.reason,
      startDate: input.startDate,
      endDate: input.endDate,
    },
  });

  await triggerOtaAvailabilityRecalculation({
    hotelId: input.hotelId,
    triggerEvent: "room_block_created",
    affectedCategoryId: created.categoryId,
    affectedRoomId: input.roomId,
    triggeredBy: userId,
  });

  return created.block;
}

export async function releaseRoomBlock(
  userId: string,
  blockId: string,
  input: { releaseRemarks?: string | null },
) {
  const access = await requireActiveAccess(userId);
  const existing = await findBlockById(blockId);
  if (!existing) {
    throw new AppError(404, "BLOCK_NOT_FOUND", "Room block not found.");
  }

  assertHotelPermission(access, "room_blocks.update", existing.hotelId);

  if (existing.status !== "active") {
    throw new AppError(400, "BLOCK_NOT_ACTIVE", "Only active blocks can be released.");
  }

  const result = await db.transaction(async (tx) => {
    const lockedRoom = await lockRoomRow(existing.roomId, tx);
    if (!lockedRoom) {
      throw new AppError(404, "ROOM_NOT_FOUND", "Associated room not found.");
    }

    const [released] = await tx
      .update(roomBlocks)
      .set({
        status: "released",
        releasedBy: userId,
        releasedAt: new Date(),
        releaseRemarks: input.releaseRemarks ?? null,
        updatedAt: new Date(),
      })
      .where(eq(roomBlocks.id, blockId))
      .returning();

    // If room is currently in maintenance and has no other active block covering today, move to cleaning
    const today = todayIsoDate();
    const remainingActiveBlocks = await tx
      .select()
      .from(roomBlocks)
      .where(and(eq(roomBlocks.roomId, existing.roomId), eq(roomBlocks.status, "active")));

    const stillBlockedToday = remainingActiveBlocks.some((b) =>
      isDateWithinInclusiveRange(today, b.startDate, b.endDate),
    );

    if (lockedRoom.status === "maintenance" && !stillBlockedToday) {
      await tx
        .update(rooms)
        .set({ status: "cleaning", updatedAt: new Date() })
        .where(eq(rooms.id, lockedRoom.id));

      await tx.insert(roomStatusHistory).values({
        hotelId: lockedRoom.hotel_id,
        roomId: lockedRoom.id,
        previousStatus: "maintenance",
        newStatus: "cleaning",
        changedBy: userId,
        reason: input.releaseRemarks
          ? `Block released: ${input.releaseRemarks}`
          : "Maintenance block released — queued for cleaning",
        source: "room_block_release",
      });
    }

    return { released, categoryId: lockedRoom.category_id };
  });

  await writeAuditLog({
    userId,
    hotelId: existing.hotelId,
    action: "room_blocks.release",
    entityType: "room_block",
    entityId: existing.id,
    metadata: {
      roomId: existing.roomId,
      releaseRemarks: input.releaseRemarks ?? null,
    },
  });

  await triggerOtaAvailabilityRecalculation({
    hotelId: existing.hotelId,
    triggerEvent: "room_block_released",
    affectedCategoryId: result.categoryId,
    affectedRoomId: existing.roomId,
    triggeredBy: userId,
  });

  return result.released;
}

export async function createRoomAllocation(
  userId: string,
  input: {
    hotelId: string;
    roomId: string;
    reservationCode: string;
    guestName: string;
    source: AllocationSource;
    channelName?: string | null;
    checkInDate: string;
    checkOutDate: string;
    status: "confirmed" | "checked_in";
    notes?: string | null;
  },
) {
  const access = await requireActiveAccess(userId);
  assertHotelPermission(access, "room_availability.create", input.hotelId);

  const created = await db.transaction(async (tx) => {
    const locked = await lockRoomRow(input.roomId, tx);
    if (!locked) {
      throw new AppError(404, "ROOM_NOT_FOUND", "Room not found.");
    }
    if (locked.hotel_id !== input.hotelId) {
      throw new AppError(
        403,
        "HOTEL_MISMATCH",
        "Room does not belong to the selected hotel organisation.",
      );
    }
    if (!locked.is_active) {
      throw new AppError(400, "ROOM_INACTIVE", "Cannot allocate an inactive room.");
    }

    // 1. Check duplicate reservation code per hotel
    const dupCode = await tx
      .select({ id: roomAllocations.id })
      .from(roomAllocations)
      .where(
        and(
          eq(roomAllocations.hotelId, input.hotelId),
          eq(roomAllocations.reservationCode, input.reservationCode),
        ),
      )
      .limit(1);
    if (dupCode.length > 0) {
      throw new AppError(
        409,
        "DUPLICATE_RESERVATION_CODE",
        `Reservation code "${input.reservationCode}" already exists in this hotel.`,
      );
    }

    // 2. Prevent overlapping allocations (transactional under FOR UPDATE lock)
    const activeAllocations = await tx
      .select()
      .from(roomAllocations)
      .where(
        and(
          eq(roomAllocations.roomId, input.roomId),
          inArray(roomAllocations.status, ["confirmed", "checked_in"]),
        ),
      );

    const overlappingAllocation = activeAllocations.find((a) =>
      staysOverlap(a.checkInDate, a.checkOutDate, input.checkInDate, input.checkOutDate),
    );
    if (overlappingAllocation) {
      throw new AppError(
        409,
        "OVERLAPPING_ALLOCATION",
        `Room ${locked.room_number} is already allocated to ${overlappingAllocation.reservationCode} (${overlappingAllocation.checkInDate} to ${overlappingAllocation.checkOutDate}).`,
      );
    }

    // 3. Prevent allocation during active maintenance/operational blocks
    const activeBlocks = await tx
      .select()
      .from(roomBlocks)
      .where(and(eq(roomBlocks.roomId, input.roomId), eq(roomBlocks.status, "active")));

    const overlappingBlock = activeBlocks.find((b) =>
      blockOverlapsStay(b.startDate, b.endDate, input.checkInDate, input.checkOutDate),
    );
    if (overlappingBlock) {
      throw new AppError(
        409,
        "ROOM_BLOCKED",
        `Room ${locked.room_number} is blocked for ${overlappingBlock.reason} (${overlappingBlock.startDate} to ${overlappingBlock.endDate}).`,
      );
    }

    // 4. Prevent category-level overbooking against unassigned OTA reservations
    await assertCategoryCapacityForNewBooking(tx, {
      hotelId: input.hotelId,
      categoryId: locked.category_id,
      checkInDate: input.checkInDate,
      checkOutDate: input.checkOutDate,
    });

    const [allocation] = await tx
      .insert(roomAllocations)
      .values({
        hotelId: input.hotelId,
        roomId: input.roomId,
        categoryId: locked.category_id,
        reservationCode: input.reservationCode,
        guestName: input.guestName,
        source: input.source,
        channelName: input.channelName ?? null,
        checkInDate: input.checkInDate,
        checkOutDate: input.checkOutDate,
        status: input.status,
        notes: input.notes ?? null,
        createdBy: userId,
      })
      .returning();

    // Update room operational status if allocation covers today
    const today = todayIsoDate();
    if (input.checkInDate <= today && today < input.checkOutDate) {
      const targetStatus: RoomStatus = input.status === "checked_in" ? "occupied" : "reserved";
      if (locked.status !== targetStatus) {
        await tx
          .update(rooms)
          .set({ status: targetStatus, updatedAt: new Date() })
          .where(eq(rooms.id, locked.id));

        await tx.insert(roomStatusHistory).values({
          hotelId: locked.hotel_id,
          roomId: locked.id,
          previousStatus: locked.status,
          newStatus: targetStatus,
          changedBy: userId,
          reason: `Room allocated to ${input.reservationCode} (${input.source})`,
          source: "reservation_allocation",
        });
      }
    }

    return { allocation, categoryId: locked.category_id, roomNumber: locked.room_number };
  });

  await writeAuditLog({
    userId,
    hotelId: input.hotelId,
    action: "room_allocations.create",
    entityType: "room_allocation",
    entityId: created.allocation.id,
    metadata: {
      roomId: input.roomId,
      roomNumber: created.roomNumber,
      reservationCode: input.reservationCode,
      source: input.source,
      checkInDate: input.checkInDate,
      checkOutDate: input.checkOutDate,
    },
  });

  await triggerOtaAvailabilityRecalculation({
    hotelId: input.hotelId,
    channelName: input.channelName ?? "Central Channel Manager",
    triggerEvent: `allocation_${input.source}`,
    affectedCategoryId: created.categoryId,
    affectedRoomId: input.roomId,
    triggeredBy: userId,
  });

  return created.allocation;
}

export async function getRoomAvailabilityData(
  userId: string,
  query: {
    hotelId?: string;
    startDate: string;
    endDate: string;
    categoryId?: string;
    floor?: string;
    state?: RoomAvailabilityState;
  },
) {
  const access = await requireActiveAccess(userId);
  const isSuperAdmin = hasGlobalPermission(access, "room_availability.view");
  const authorizedHotels = await (async () => {
    const scope = hotelIdsForPermission(access, "room_availability.view");
    if (scope === "all") return listHotels({});
    return listHotels({ ids: scope });
  })();

  const selectedHotelIds = await resolveScopedHotelIds(
    access,
    "room_availability.view",
    query.hotelId,
  );

  const today = todayIsoDate();
  await expireStaleRoomBlocks(today, selectedHotelIds);

  const [
    allRooms,
    categories,
    activeBlocks,
    activeAllocations,
    unassignedOtaReservations,
    syncLogs,
    assignments,
  ] = await Promise.all([
    listRoomsWithFilters({
      hotelIds: selectedHotelIds,
      categoryId: query.categoryId,
      floor: query.floor,
    }),
    listCategoriesByHotels(selectedHotelIds, false),
    listBlocksForHotels(selectedHotelIds, { status: "active" }),
    listActiveAllocationsForHotels(selectedHotelIds),
    selectedHotelIds.length > 0
      ? db
          .select({
            roomCategoryId: otaReservations.roomCategoryId,
            checkInDate: otaReservations.checkInDate,
            checkOutDate: otaReservations.checkOutDate,
          })
          .from(otaReservations)
          .where(
            and(
              inArray(otaReservations.hotelId, selectedHotelIds),
              isNull(otaReservations.allocationId),
              ne(otaReservations.bookingStatus, "cancelled"),
            ),
          )
      : Promise.resolve([]),
    listOtaSyncLogsForHotels(selectedHotelIds, 25),
    listServiceAssignments({ hotelIds: selectedHotelIds }).catch(() => []),
  ]);

  function findAssignedManagerName(hotelId: string, floor: string): string | null {
    const hotelAssignments = assignments.filter((a) => a.hotelId === hotelId);
    if (hotelAssignments.length === 0) return null;

    const normRoomFloor = floor.trim().toLowerCase();
    const matchesFloor = (assignmentFloor: string) => {
      const normAssign = assignmentFloor.trim().toLowerCase();
      if (!normAssign) return false;
      if (normAssign.includes("all floor")) return true;
      if (normRoomFloor && (normAssign.includes(normRoomFloor) || normRoomFloor.includes(normAssign))) {
        return true;
      }
      return false;
    };

    const onDutyFloorMatch = hotelAssignments.find((a) => a.onDuty && matchesFloor(a.floor));
    if (onDutyFloorMatch) return onDutyFloorMatch.managerName;

    const anyFloorMatch = hotelAssignments.find((a) => matchesFloor(a.floor));
    if (anyFloorMatch) return anyFloorMatch.managerName;

    const onDutyHotelFallback = hotelAssignments.find((a) => a.onDuty);
    return onDutyHotelFallback?.managerName ?? null;
  }

  const evaluatedRooms = allRooms.map((room) => {
    const overlappingBlocks = activeBlocks.filter(
      (b) =>
        b.roomId === room.id && blockOverlapsStay(b.startDate, b.endDate, query.startDate, query.endDate),
    );
    const overlappingAllocations = activeAllocations.filter(
      (a) =>
        a.roomId === room.id &&
        staysOverlap(a.checkInDate, a.checkOutDate, query.startDate, query.endDate),
    );
    const availabilityState = computeRoomAvailabilityState(
      { id: room.id, status: room.status, isActive: room.isActive },
      query.startDate,
      query.endDate,
      activeAllocations,
      activeBlocks,
      today,
    );

    return {
      ...room,
      availabilityState,
      assignedManagerName: findAssignedManagerName(room.hotelId, room.floor),
      overlappingBlocks,
      overlappingAllocations,
    };
  });

  const totals = {
    total: evaluatedRooms.length,
    available: 0,
    reserved: 0,
    occupied: 0,
    blocked: 0,
    cleaning: 0,
    maintenance: 0,
  };

  const categoryBreakdownMap = new Map<
    string,
    {
      categoryId: string;
      categoryName: string;
      categoryCode: string;
      baseRate: string;
      totalRooms: number;
      available: number;
      reserved: number;
      occupied: number;
      blocked: number;
      unavailable: number;
      unassignedOtaHolds: number;
    }
  >();

  for (const room of evaluatedRooms) {
    totals[room.availabilityState] += 1;

    const bucket = categoryBreakdownMap.get(room.categoryId) ?? {
      categoryId: room.categoryId,
      categoryName: room.categoryName,
      categoryCode: room.categoryCode,
      baseRate: room.categoryBaseRate,
      totalRooms: 0,
      available: 0,
      reserved: 0,
      occupied: 0,
      blocked: 0,
      unavailable: 0,
      unassignedOtaHolds: 0,
    };
    bucket.totalRooms += 1;
    if (room.availabilityState === "available") bucket.available += 1;
    else if (room.availabilityState === "reserved") bucket.reserved += 1;
    else if (room.availabilityState === "occupied") bucket.occupied += 1;
    else if (room.availabilityState === "blocked") bucket.blocked += 1;
    else bucket.unavailable += 1;
    categoryBreakdownMap.set(room.categoryId, bucket);
  }

  // Subtract peak nightly unassigned OTA holds overlapping [startDate, endDate) per category
  // so Room Availability never over-reports sellable rooms when OTA bookings are pending assignment.
  for (const bucket of categoryBreakdownMap.values()) {
    const catOta = unassignedOtaReservations.filter(
      (res) =>
        res.roomCategoryId === bucket.categoryId &&
        staysOverlap(res.checkInDate, res.checkOutDate, query.startDate, query.endDate),
    );
    if (catOta.length === 0) continue;

    let peakHolds = 0;
    let cursor = query.startDate;
    let guard = 0;
    while (cursor < query.endDate && guard < 90) {
      const nextDate = addDaysIso(cursor, 1);
      const nightHolds = catOta.filter((res) =>
        staysOverlap(res.checkInDate, res.checkOutDate, cursor, nextDate),
      ).length;
      if (nightHolds > peakHolds) peakHolds = nightHolds;
      cursor = nextDate;
      guard += 1;
    }

    if (peakHolds > 0) {
      bucket.unassignedOtaHolds = peakHolds;
      const deducted = Math.min(bucket.available, peakHolds);
      bucket.available -= deducted;
      bucket.reserved += deducted;
      totals.available = Math.max(0, totals.available - deducted);
      totals.reserved += deducted;
    }
  }

  const filteredRooms = query.state
    ? evaluatedRooms.filter((r) => r.availabilityState === query.state)
    : evaluatedRooms;

  const floors = [...new Set(allRooms.map((r) => r.floor))].sort();
  const openConflicts = syncLogs.filter((l) => l.status === "conflict" && l.conflictStatus === "open");

  return {
    isSuperAdmin,
    hotels: authorizedHotels,
    selectedHotelId: query.hotelId ?? (selectedHotelIds.length === 1 ? selectedHotelIds[0] : null),
    startDate: query.startDate,
    endDate: query.endDate,
    totals,
    floors,
    categories,
    categoryBreakdown: [...categoryBreakdownMap.values()].sort((a, b) =>
      a.categoryName.localeCompare(b.categoryName),
    ),
    rooms: filteredRooms,
    otaSyncLogs: syncLogs,
    openConflictsCount: openConflicts.length,
    permissions: {
      canAllocate:
        selectedHotelIds.length > 0 &&
        selectedHotelIds.every((id) => hasPermission(access, "room_availability.create", id)),
      canManageBlocks:
        selectedHotelIds.length > 0 &&
        selectedHotelIds.every((id) => hasPermission(access, "room_blocks.create", id)),
      canUpdateStatus:
        selectedHotelIds.length > 0 &&
        selectedHotelIds.every((id) => hasPermission(access, "rooms.update", id)),
      canResyncOta:
        selectedHotelIds.length > 0 &&
        selectedHotelIds.every((id) => hasPermission(access, "ota_sync.update", id)),
    },
  };
}

export async function listAuthorizedOtaSyncLogs(userId: string, hotelId?: string) {
  const access = await requireActiveAccess(userId);
  const hotelIds = await resolveScopedHotelIds(access, "ota_sync.view", hotelId);
  return listOtaSyncLogsForHotels(hotelIds, 40);
}

export async function triggerAuthorizedOtaResync(
  userId: string,
  input: {
    hotelId: string;
    channelName: string;
    categoryId?: string | null;
    otaReportedCount?: number | null;
    simulateFailure?: boolean;
    resolveConflictId?: string;
  },
) {
  const access = await requireActiveAccess(userId);
  assertHotelPermission(access, "ota_sync.update", input.hotelId);

  if (input.resolveConflictId) {
    const resolved = await resolveOtaConflictAndResync({
      hotelId: input.hotelId,
      conflictLogId: input.resolveConflictId,
      userId,
    });
    if (!resolved) {
      throw new AppError(404, "CONFLICT_NOT_FOUND", "OTA conflict record not found.");
    }
    return resolved;
  }

  return triggerOtaAvailabilityRecalculation({
    hotelId: input.hotelId,
    channelName: input.channelName,
    triggerEvent: "manual_resync",
    affectedCategoryId: input.categoryId ?? null,
    triggeredBy: userId,
    otaReportedCount: input.otaReportedCount ?? null,
    simulateFailure: input.simulateFailure ?? false,
  });
}

export async function updateAuthorizedOtaConflictStatus(
  userId: string,
  logId: string,
  input: {
    conflictStatus: "resolved" | "ignored";
    remarks?: string | null;
  },
) {
  const access = await requireActiveAccess(userId);
  const existing = await findOtaSyncLogById(logId);
  if (!existing) {
    throw new AppError(404, "CONFLICT_NOT_FOUND", "OTA sync conflict record not found.");
  }

  assertHotelPermission(access, "ota_sync.update", existing.hotelId);

  if (existing.status !== "conflict") {
    throw new AppError(
      400,
      "NOT_A_CONFLICT",
      "Only OTA sync records with status 'conflict' can be resolved or ignored.",
    );
  }

  const now = new Date();
  const nextPayload = {
    ...(existing.payload ?? {}),
    ...(input.remarks ? { resolutionRemarks: input.remarks } : {}),
  };

  const [updated] = await db
    .update(otaSyncLogs)
    .set({
      conflictStatus: input.conflictStatus,
      resolvedBy: userId,
      resolvedAt: now,
      payload: nextPayload,
    })
    .where(eq(otaSyncLogs.id, existing.id))
    .returning();

  await writeAuditLog({
    userId,
    hotelId: existing.hotelId,
    action: `ota_sync.conflict_${input.conflictStatus}`,
    entityType: "ota_sync_log",
    entityId: existing.id,
    metadata: {
      channelName: existing.channelName,
      previousConflictStatus: existing.conflictStatus,
      newConflictStatus: input.conflictStatus,
      remarks: input.remarks ?? null,
    },
  });

  return updated;
}
