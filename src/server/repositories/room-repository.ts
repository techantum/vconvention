import { and, asc, desc, eq, ilike, inArray, lt, sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { user } from "@/lib/db/auth-schema";
import {
  hotels,
  otaSyncLogs,
  roomAllocations,
  roomBlocks,
  roomCategories,
  rooms,
  roomStatusHistory,
} from "@/lib/db/domain-schema";
import type { RoomStatus } from "@/lib/rooms/rules";

export type DbOrTx = Pick<typeof db, "select" | "insert" | "update" | "delete" | "execute">;

export async function listCategoriesByHotels(hotelIds: string[], activeOnly = false) {
  if (hotelIds.length === 0) return [];
  const conditions: SQL[] = [inArray(roomCategories.hotelId, hotelIds)];
  if (activeOnly) conditions.push(eq(roomCategories.status, "active"));

  return db
    .select({
      id: roomCategories.id,
      hotelId: roomCategories.hotelId,
      name: roomCategories.name,
      code: roomCategories.code,
      baseRate: roomCategories.baseRate,
      maxAdults: roomCategories.maxAdults,
      maxChildren: roomCategories.maxChildren,
      status: roomCategories.status,
    })
    .from(roomCategories)
    .where(and(...conditions))
    .orderBy(asc(roomCategories.name));
}

export async function findCategoryById(categoryId: string, executor: DbOrTx = db) {
  const [row] = await executor
    .select({
      id: roomCategories.id,
      hotelId: roomCategories.hotelId,
      name: roomCategories.name,
      code: roomCategories.code,
      baseRate: roomCategories.baseRate,
      status: roomCategories.status,
    })
    .from(roomCategories)
    .where(eq(roomCategories.id, categoryId))
    .limit(1);
  return row ?? null;
}

export async function findRoomById(roomId: string, executor: DbOrTx = db) {
  const [row] = await executor
    .select({
      id: rooms.id,
      hotelId: rooms.hotelId,
      hotelName: hotels.name,
      hotelCode: hotels.code,
      categoryId: rooms.categoryId,
      categoryName: roomCategories.name,
      categoryCode: roomCategories.code,
      categoryBaseRate: roomCategories.baseRate,
      roomNumber: rooms.roomNumber,
      floor: rooms.floor,
      location: rooms.location,
      description: rooms.description,
      status: rooms.status,
      housekeepingStatus: rooms.housekeepingStatus,
      isActive: rooms.isActive,
      serviceManagerId: rooms.serviceManagerId,
      amenitiesSummary: rooms.amenitiesSummary,
      createdAt: rooms.createdAt,
      updatedAt: rooms.updatedAt,
    })
    .from(rooms)
    .innerJoin(hotels, eq(rooms.hotelId, hotels.id))
    .innerJoin(roomCategories, eq(rooms.categoryId, roomCategories.id))
    .where(eq(rooms.id, roomId))
    .limit(1);

  return row ?? null;
}

/**
 * Acquire a row-level FOR UPDATE lock on a room inside a transaction to
 * serialize concurrent allocations, maintenance blocks, and status changes.
 */
export async function lockRoomRow(roomId: string, tx: DbOrTx) {
  const result = await tx.execute(
    sql`SELECT id, hotel_id, category_id, room_number, status, is_active FROM rooms WHERE id = ${roomId} FOR UPDATE`,
  );
  const row = result.rows[0] as
    | {
        id: string;
        hotel_id: string;
        category_id: string;
        room_number: string;
        status: RoomStatus;
        is_active: boolean;
      }
    | undefined;
  return row ?? null;
}

export async function listRoomsWithFilters(filter: {
  hotelIds: string[];
  categoryId?: string;
  floor?: string;
  status?: RoomStatus;
  q?: string;
}) {
  if (filter.hotelIds.length === 0) return [];

  const conditions: SQL[] = [inArray(rooms.hotelId, filter.hotelIds)];
  if (filter.categoryId) conditions.push(eq(rooms.categoryId, filter.categoryId));
  if (filter.floor) conditions.push(eq(rooms.floor, filter.floor));
  if (filter.status) conditions.push(eq(rooms.status, filter.status));
  if (filter.q) conditions.push(ilike(rooms.roomNumber, `%${filter.q}%`));

  return db
    .select({
      id: rooms.id,
      hotelId: rooms.hotelId,
      hotelName: hotels.name,
      hotelCode: hotels.code,
      categoryId: rooms.categoryId,
      categoryName: roomCategories.name,
      categoryCode: roomCategories.code,
      categoryBaseRate: roomCategories.baseRate,
      roomNumber: rooms.roomNumber,
      floor: rooms.floor,
      location: rooms.location,
      description: rooms.description,
      status: rooms.status,
      housekeepingStatus: rooms.housekeepingStatus,
      isActive: rooms.isActive,
      serviceManagerId: rooms.serviceManagerId,
      amenitiesSummary: rooms.amenitiesSummary,
      createdAt: rooms.createdAt,
      updatedAt: rooms.updatedAt,
    })
    .from(rooms)
    .innerJoin(hotels, eq(rooms.hotelId, hotels.id))
    .innerJoin(roomCategories, eq(rooms.categoryId, roomCategories.id))
    .where(and(...conditions))
    .orderBy(asc(hotels.name), asc(rooms.floor), asc(rooms.roomNumber));
}

export async function listRoomStatusSummary(hotelIds: string[]) {
  if (hotelIds.length === 0) {
    return {
      total: 0,
      available: 0,
      reserved: 0,
      occupied: 0,
      cleaning: 0,
      maintenance: 0,
      floors: [] as string[],
    };
  }

  const rows = await db
    .select({
      status: rooms.status,
      floor: rooms.floor,
    })
    .from(rooms)
    .where(inArray(rooms.hotelId, hotelIds));

  const counts = {
    total: rows.length,
    available: 0,
    reserved: 0,
    occupied: 0,
    cleaning: 0,
    maintenance: 0,
  };
  const floorSet = new Set<string>();

  for (const row of rows) {
    counts[row.status] += 1;
    if (row.floor) floorSet.add(row.floor);
  }

  return {
    ...counts,
    floors: [...floorSet].sort(),
  };
}

export async function listStatusHistoryForRoom(roomId: string, limit = 50) {
  return db
    .select({
      id: roomStatusHistory.id,
      roomId: roomStatusHistory.roomId,
      previousStatus: roomStatusHistory.previousStatus,
      newStatus: roomStatusHistory.newStatus,
      reason: roomStatusHistory.reason,
      source: roomStatusHistory.source,
      createdAt: roomStatusHistory.createdAt,
      changedById: roomStatusHistory.changedBy,
      changedByName: user.name,
      changedByEmail: user.email,
    })
    .from(roomStatusHistory)
    .leftJoin(user, eq(roomStatusHistory.changedBy, user.id))
    .where(eq(roomStatusHistory.roomId, roomId))
    .orderBy(desc(roomStatusHistory.createdAt))
    .limit(limit);
}

export async function listBlocksForRoom(roomId: string, executor: DbOrTx = db) {
  return executor
    .select({
      id: roomBlocks.id,
      hotelId: roomBlocks.hotelId,
      roomId: roomBlocks.roomId,
      reason: roomBlocks.reason,
      startDate: roomBlocks.startDate,
      endDate: roomBlocks.endDate,
      remarks: roomBlocks.remarks,
      status: roomBlocks.status,
      createdBy: roomBlocks.createdBy,
      releasedBy: roomBlocks.releasedBy,
      releasedAt: roomBlocks.releasedAt,
      releaseRemarks: roomBlocks.releaseRemarks,
      createdAt: roomBlocks.createdAt,
    })
    .from(roomBlocks)
    .where(eq(roomBlocks.roomId, roomId))
    .orderBy(desc(roomBlocks.createdAt));
}

export async function listBlocksForHotels(
  hotelIds: string[],
  options?: { status?: "active" | "released" | "expired"; roomId?: string },
) {
  if (hotelIds.length === 0) return [];
  const conditions: SQL[] = [inArray(roomBlocks.hotelId, hotelIds)];
  if (options?.status) conditions.push(eq(roomBlocks.status, options.status));
  if (options?.roomId) conditions.push(eq(roomBlocks.roomId, options.roomId));

  return db
    .select({
      id: roomBlocks.id,
      hotelId: roomBlocks.hotelId,
      roomId: roomBlocks.roomId,
      roomNumber: rooms.roomNumber,
      floor: rooms.floor,
      categoryName: roomCategories.name,
      reason: roomBlocks.reason,
      startDate: roomBlocks.startDate,
      endDate: roomBlocks.endDate,
      remarks: roomBlocks.remarks,
      status: roomBlocks.status,
      createdBy: roomBlocks.createdBy,
      releasedBy: roomBlocks.releasedBy,
      releasedAt: roomBlocks.releasedAt,
      releaseRemarks: roomBlocks.releaseRemarks,
      createdAt: roomBlocks.createdAt,
    })
    .from(roomBlocks)
    .innerJoin(rooms, eq(roomBlocks.roomId, rooms.id))
    .innerJoin(roomCategories, eq(rooms.categoryId, roomCategories.id))
    .where(and(...conditions))
    .orderBy(desc(roomBlocks.createdAt));
}

export async function findBlockById(blockId: string, executor: DbOrTx = db) {
  const [row] = await executor
    .select()
    .from(roomBlocks)
    .where(eq(roomBlocks.id, blockId))
    .limit(1);
  return row ?? null;
}

export async function listAllocationsForRoom(roomId: string, executor: DbOrTx = db) {
  return executor
    .select({
      id: roomAllocations.id,
      hotelId: roomAllocations.hotelId,
      roomId: roomAllocations.roomId,
      categoryId: roomAllocations.categoryId,
      reservationCode: roomAllocations.reservationCode,
      guestName: roomAllocations.guestName,
      source: roomAllocations.source,
      channelName: roomAllocations.channelName,
      checkInDate: roomAllocations.checkInDate,
      checkOutDate: roomAllocations.checkOutDate,
      status: roomAllocations.status,
      notes: roomAllocations.notes,
      createdAt: roomAllocations.createdAt,
    })
    .from(roomAllocations)
    .where(eq(roomAllocations.roomId, roomId))
    .orderBy(desc(roomAllocations.checkInDate));
}

export async function listActiveAllocationsForHotels(hotelIds: string[]) {
  if (hotelIds.length === 0) return [];
  return db
    .select({
      id: roomAllocations.id,
      hotelId: roomAllocations.hotelId,
      roomId: roomAllocations.roomId,
      categoryId: roomAllocations.categoryId,
      reservationCode: roomAllocations.reservationCode,
      guestName: roomAllocations.guestName,
      source: roomAllocations.source,
      channelName: roomAllocations.channelName,
      checkInDate: roomAllocations.checkInDate,
      checkOutDate: roomAllocations.checkOutDate,
      status: roomAllocations.status,
    })
    .from(roomAllocations)
    .where(
      and(
        inArray(roomAllocations.hotelId, hotelIds),
        inArray(roomAllocations.status, ["confirmed", "checked_in"]),
      ),
    );
}

export async function expireStaleRoomBlocks(
  todayIso: string,
  hotelIds?: string[],
  executor: DbOrTx = db,
) {
  const conditions: SQL[] = [
    eq(roomBlocks.status, "active"),
    lt(roomBlocks.endDate, todayIso),
  ];
  if (hotelIds && hotelIds.length > 0) {
    conditions.push(inArray(roomBlocks.hotelId, hotelIds));
  }
  const updated = await executor
    .update(roomBlocks)
    .set({
      status: "expired",
      updatedAt: new Date(),
    })
    .where(and(...conditions))
    .returning({ id: roomBlocks.id });
  return updated.length;
}

export async function findOtaSyncLogById(logId: string, executor: DbOrTx = db) {
  const [row] = await executor
    .select()
    .from(otaSyncLogs)
    .where(eq(otaSyncLogs.id, logId))
    .limit(1);
  return row ?? null;
}

export async function listOtaSyncLogsForHotels(hotelIds: string[], limit = 40) {
  if (hotelIds.length === 0) return [];
  return db
    .select({
      id: otaSyncLogs.id,
      hotelId: otaSyncLogs.hotelId,
      channelName: otaSyncLogs.channelName,
      triggerEvent: otaSyncLogs.triggerEvent,
      status: otaSyncLogs.status,
      affectedCategoryId: otaSyncLogs.affectedCategoryId,
      categoryName: roomCategories.name,
      affectedRoomId: otaSyncLogs.affectedRoomId,
      roomNumber: rooms.roomNumber,
      centralAvailableCount: otaSyncLogs.centralAvailableCount,
      otaReportedCount: otaSyncLogs.otaReportedCount,
      conflictDetails: otaSyncLogs.conflictDetails,
      conflictStatus: otaSyncLogs.conflictStatus,
      triggeredBy: otaSyncLogs.triggeredBy,
      resolvedBy: otaSyncLogs.resolvedBy,
      resolvedAt: otaSyncLogs.resolvedAt,
      payload: otaSyncLogs.payload,
      createdAt: otaSyncLogs.createdAt,
    })
    .from(otaSyncLogs)
    .leftJoin(roomCategories, eq(otaSyncLogs.affectedCategoryId, roomCategories.id))
    .leftJoin(rooms, eq(otaSyncLogs.affectedRoomId, rooms.id))
    .where(inArray(otaSyncLogs.hotelId, hotelIds))
    .orderBy(desc(otaSyncLogs.createdAt))
    .limit(limit);
}
