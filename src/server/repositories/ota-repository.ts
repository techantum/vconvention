import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { startOfTodayIst } from "@/lib/utils/indian-format";
import {
  otaChannelConnections,
  otaReservations,
  otaRoomRateMappings,
  otaSyncLogs,
  roomCategories,
  roomRatePlans,
} from "@/lib/db/domain-schema";

export async function listChannelConnectionsByHotelIds(hotelIds: string[]) {
  if (hotelIds.length === 0) return [];
  return db
    .select()
    .from(otaChannelConnections)
    .where(inArray(otaChannelConnections.hotelId, hotelIds))
    .orderBy(otaChannelConnections.createdAt);
}

export async function findChannelConnectionById(connectionId: string) {
  const [row] = await db
    .select()
    .from(otaChannelConnections)
    .where(eq(otaChannelConnections.id, connectionId))
    .limit(1);
  return row ?? null;
}

export async function findChannelConnectionByChannexPropertyId(propertyId: string) {
  const [row] = await db
    .select()
    .from(otaChannelConnections)
    .where(
      sql`${otaChannelConnections.channexPropertyId} = ${propertyId} OR ${otaChannelConnections.externalPropertyId} = ${propertyId}`,
    )
    .limit(1);
  return row ?? null;
}

export async function listRoomRateMappingsByHotelIds(
  hotelIds: string[],
  channelConnectionId?: string,
) {
  if (hotelIds.length === 0) return [];
  const conditions = [inArray(otaRoomRateMappings.hotelId, hotelIds)];
  if (channelConnectionId) {
    conditions.push(eq(otaRoomRateMappings.channelConnectionId, channelConnectionId));
  }

  return db
    .select({
      id: otaRoomRateMappings.id,
      hotelId: otaRoomRateMappings.hotelId,
      channelConnectionId: otaRoomRateMappings.channelConnectionId,
      channelName: otaChannelConnections.channelName,
      channelCode: otaChannelConnections.channelCode,
      roomCategoryId: otaRoomRateMappings.roomCategoryId,
      roomCategoryName: roomCategories.name,
      roomCategoryCode: roomCategories.code,
      ratePlanId: otaRoomRateMappings.ratePlanId,
      ratePlanName: roomRatePlans.planName,
      externalRoomTypeId: otaRoomRateMappings.externalRoomTypeId,
      externalRoomTypeName: otaRoomRateMappings.externalRoomTypeName,
      externalRatePlanId: otaRoomRateMappings.externalRatePlanId,
      externalRatePlanName: otaRoomRateMappings.externalRatePlanName,
      markupPercent: otaRoomRateMappings.markupPercent,
      status: otaRoomRateMappings.status,
      isActive: otaRoomRateMappings.isActive,
      createdAt: otaRoomRateMappings.createdAt,
      updatedAt: otaRoomRateMappings.updatedAt,
    })
    .from(otaRoomRateMappings)
    .innerJoin(
      otaChannelConnections,
      eq(otaRoomRateMappings.channelConnectionId, otaChannelConnections.id),
    )
    .innerJoin(roomCategories, eq(otaRoomRateMappings.roomCategoryId, roomCategories.id))
    .leftJoin(roomRatePlans, eq(otaRoomRateMappings.ratePlanId, roomRatePlans.id))
    .where(and(...conditions))
    .orderBy(otaChannelConnections.channelName, roomCategories.name);
}

export async function findRoomRateMappingById(mappingId: string) {
  const [row] = await db
    .select()
    .from(otaRoomRateMappings)
    .where(eq(otaRoomRateMappings.id, mappingId))
    .limit(1);
  return row ?? null;
}

export async function countActiveRoomCategoriesByHotel(hotelIds: string[]) {
  if (hotelIds.length === 0) return new Map<string, number>();
  const rows = await db
    .select({
      hotelId: roomCategories.hotelId,
      count: sql<number>`count(*)::int`,
    })
    .from(roomCategories)
    .where(and(inArray(roomCategories.hotelId, hotelIds), eq(roomCategories.status, "active")))
    .groupBy(roomCategories.hotelId);

  const map = new Map<string, number>();
  for (const row of rows) {
    map.set(row.hotelId, row.count);
  }
  return map;
}

export async function getOtaSyncStatsForHotels(hotelIds: string[]) {
  if (hotelIds.length === 0) {
    return {
      updatesToday: 0,
      successToday: 0,
      openConflicts: 0,
      lastSyncAt: null as Date | null,
    };
  }

  const startOfDay = startOfTodayIst();

  const [todayStats] = await db
    .select({
      total: sql<number>`count(*)::int`,
      success: sql<number>`count(*) filter (where ${otaSyncLogs.status} = 'success')::int`,
      lastSyncAt: sql<Date | null>`max(${otaSyncLogs.createdAt})`,
    })
    .from(otaSyncLogs)
    .where(and(inArray(otaSyncLogs.hotelId, hotelIds), gte(otaSyncLogs.createdAt, startOfDay)));

  const [conflictStats] = await db
    .select({
      openConflicts: sql<number>`count(*)::int`,
    })
    .from(otaSyncLogs)
    .where(and(inArray(otaSyncLogs.hotelId, hotelIds), eq(otaSyncLogs.conflictStatus, "open")));

  const rawLastSync = todayStats?.lastSyncAt;
  const parsedLastSync =
    rawLastSync instanceof Date
      ? rawLastSync
      : rawLastSync
        ? new Date(String(rawLastSync))
        : null;

  return {
    updatesToday: todayStats?.total ?? 0,
    successToday: todayStats?.success ?? 0,
    openConflicts: conflictStats?.openConflicts ?? 0,
    lastSyncAt: parsedLastSync && !Number.isNaN(parsedLastSync.getTime()) ? parsedLastSync : null,
  };
}

export async function listOtaReservationsByHotelIds(hotelIds: string[], limit = 100) {
  if (hotelIds.length === 0) return [];
  return db
    .select()
    .from(otaReservations)
    .where(inArray(otaReservations.hotelId, hotelIds))
    .orderBy(desc(otaReservations.createdAt))
    .limit(limit);
}
