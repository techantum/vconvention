import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { otaSyncLogs, roomAllocations, roomBlocks, rooms } from "@/lib/db/domain-schema";
import {
  addDaysIso,
  computeRoomAvailabilityState,
  detectOtaInventoryConflict,
  todayIsoDate,
} from "@/lib/rooms/rules";
import { writeAuditLog } from "@/server/services/audit-service";

export type TriggerOtaSyncInput = {
  hotelId: string;
  triggerEvent: string;
  channelName?: string;
  affectedCategoryId?: string | null;
  affectedRoomId?: string | null;
  triggeredBy?: string | null;
  otaReportedCount?: number | null;
  simulateFailure?: boolean;
};

/**
 * Recalculate central availability from physical inventory, active allocations,
 * and approved maintenance blocks, then record an OTA synchronisation event.
 * Never overwrites central inventory based on an unverified OTA response.
 */
export async function triggerOtaAvailabilityRecalculation(input: TriggerOtaSyncInput) {
  const today = todayIsoDate();
  const tomorrow = addDaysIso(today, 1);

  const roomConditions = [eq(rooms.hotelId, input.hotelId)];
  if (input.affectedCategoryId) {
    roomConditions.push(eq(rooms.categoryId, input.affectedCategoryId));
  }

  const [hotelRooms, activeBlocks, activeAllocations] = await Promise.all([
    db
      .select({
        id: rooms.id,
        status: rooms.status,
        isActive: rooms.isActive,
      })
      .from(rooms)
      .where(and(...roomConditions)),
    db
      .select({
        roomId: roomBlocks.roomId,
        startDate: roomBlocks.startDate,
        endDate: roomBlocks.endDate,
        status: roomBlocks.status,
      })
      .from(roomBlocks)
      .where(and(eq(roomBlocks.hotelId, input.hotelId), eq(roomBlocks.status, "active"))),
    db
      .select({
        roomId: roomAllocations.roomId,
        checkInDate: roomAllocations.checkInDate,
        checkOutDate: roomAllocations.checkOutDate,
        status: roomAllocations.status,
      })
      .from(roomAllocations)
      .where(eq(roomAllocations.hotelId, input.hotelId)),
  ]);

  let centralAvailableCount = 0;
  for (const room of hotelRooms) {
    const state = computeRoomAvailabilityState(
      room,
      today,
      tomorrow,
      activeAllocations,
      activeBlocks,
      today,
    );
    if (state === "available") centralAvailableCount += 1;
  }

  const channelName = input.channelName ?? "Central Channel Manager";
  let syncStatus: "success" | "failed" | "conflict" = "success";
  let conflictDetails: string | null = null;
  let conflictStatus: "open" | "resolved" | null = null;

  if (input.simulateFailure) {
    syncStatus = "failed";
    conflictDetails = `Channel ${channelName} did not acknowledge availability push. Central inventory (${centralAvailableCount} available) preserved.`;
  } else {
    const conflict = detectOtaInventoryConflict(centralAvailableCount, input.otaReportedCount);
    if (conflict.hasConflict) {
      syncStatus = "conflict";
      conflictDetails = conflict.details;
      conflictStatus = "open";
    }
  }

  const [log] = await db
    .insert(otaSyncLogs)
    .values({
      hotelId: input.hotelId,
      channelName,
      triggerEvent: input.triggerEvent,
      status: syncStatus,
      affectedCategoryId: input.affectedCategoryId ?? null,
      affectedRoomId: input.affectedRoomId ?? null,
      centralAvailableCount,
      otaReportedCount: input.otaReportedCount ?? centralAvailableCount,
      conflictDetails,
      conflictStatus,
      triggeredBy: input.triggeredBy ?? null,
      payload: {
        windowStart: today,
        windowEnd: tomorrow,
        physicalRoomCount: hotelRooms.length,
        centralInventoryAuthoritative: true,
      },
    })
    .returning();

  await writeAuditLog({
    userId: input.triggeredBy ?? null,
    hotelId: input.hotelId,
    action: `ota_sync.${syncStatus}`,
    entityType: "ota_sync_log",
    entityId: log.id,
    metadata: {
      channelName,
      triggerEvent: input.triggerEvent,
      centralAvailableCount,
      otaReportedCount: input.otaReportedCount ?? centralAvailableCount,
    },
  });

  return log;
}

export async function resolveOtaConflictAndResync(input: {
  hotelId: string;
  conflictLogId: string;
  userId: string;
}) {
  const [existing] = await db
    .select()
    .from(otaSyncLogs)
    .where(and(eq(otaSyncLogs.id, input.conflictLogId), eq(otaSyncLogs.hotelId, input.hotelId)))
    .limit(1);

  if (!existing) return null;

  await db
    .update(otaSyncLogs)
    .set({
      conflictStatus: "resolved",
      resolvedBy: input.userId,
      resolvedAt: new Date(),
    })
    .where(eq(otaSyncLogs.id, existing.id));

  return triggerOtaAvailabilityRecalculation({
    hotelId: input.hotelId,
    channelName: existing.channelName,
    triggerEvent: "conflict_resync_authoritative_push",
    affectedCategoryId: existing.affectedCategoryId,
    affectedRoomId: existing.affectedRoomId,
    triggeredBy: input.userId,
  });
}
