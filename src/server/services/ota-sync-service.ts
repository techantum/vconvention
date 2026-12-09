import { and, eq, isNull, ne } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  otaChannelConnections,
  otaReservations,
  otaRoomRateMappings,
  otaSyncLogs,
  roomAllocations,
  roomBlocks,
  rooms,
} from "@/lib/db/domain-schema";
import { decryptOtaSecret } from "@/lib/ota/crypto";
import type { AvailabilityUpdateItem } from "@/lib/ota/types";
import {
  addDaysIso,
  computeRoomAvailabilityState,
  detectOtaInventoryConflict,
  staysOverlap,
  todayIsoDate,
} from "@/lib/rooms/rules";
import { channexAdapter } from "@/server/integrations/channex/client";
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

  const otaResvConditions = [
    eq(otaReservations.hotelId, input.hotelId),
    isNull(otaReservations.allocationId),
    ne(otaReservations.bookingStatus, "cancelled"),
  ];
  if (input.affectedCategoryId) {
    otaResvConditions.push(eq(otaReservations.roomCategoryId, input.affectedCategoryId));
  }

  const [hotelRooms, activeBlocks, activeAllocations, unassignedOtaReservations] =
    await Promise.all([
      db
        .select({
          id: rooms.id,
          categoryId: rooms.categoryId,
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
      db
        .select({
          roomCategoryId: otaReservations.roomCategoryId,
          checkInDate: otaReservations.checkInDate,
          checkOutDate: otaReservations.checkOutDate,
        })
        .from(otaReservations)
        .where(and(...otaResvConditions)),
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
  const todayUnassignedOtaHolds = unassignedOtaReservations.filter((res) =>
    staysOverlap(res.checkInDate, res.checkOutDate, today, tomorrow),
  ).length;
  centralAvailableCount = Math.max(0, centralAvailableCount - todayUnassignedOtaHolds);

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

  // Also push live availability to any enabled Channex connections mapped for this hotel
  let channexPushedCount = 0;
  if (!input.simulateFailure) {
    try {
      const enabledConnections = await db
        .select()
        .from(otaChannelConnections)
        .where(
          and(
            eq(otaChannelConnections.hotelId, input.hotelId),
            eq(otaChannelConnections.isSyncEnabled, true),
          ),
        );

      for (const conn of enabledConnections) {
        const mappings = await db
          .select()
          .from(otaRoomRateMappings)
          .where(
            and(
              eq(otaRoomRateMappings.channelConnectionId, conn.id),
              eq(otaRoomRateMappings.isActive, true),
            ),
          );
        const targetMappings = input.affectedCategoryId
          ? mappings.filter((m) => m.roomCategoryId === input.affectedCategoryId)
          : mappings;

        if (targetMappings.length === 0) continue;

        const decryptedKey = decryptOtaSecret(conn.encryptedApiKey);
        const targetPropertyId = conn.channexPropertyId || conn.externalPropertyId;
        const updates: AvailabilityUpdateItem[] = [];
        const daysToPush = 30;

        for (const mapping of targetMappings) {
          const catRooms = hotelRooms.filter((r) => r.categoryId === mapping.roomCategoryId);
          for (let offset = 0; offset < daysToPush; offset += 1) {
            const d = addDaysIso(today, offset);
            const nextD = addDaysIso(d, 1);
            let avail = 0;
            for (const room of catRooms) {
              if (
                computeRoomAvailabilityState(
                  room,
                  d,
                  nextD,
                  activeAllocations,
                  activeBlocks,
                  today,
                ) === "available"
              ) {
                avail += 1;
              }
            }
            const unassignedHolds = unassignedOtaReservations.filter(
              (res) =>
                res.roomCategoryId === mapping.roomCategoryId &&
                staysOverlap(res.checkInDate, res.checkOutDate, d, nextD),
            ).length;
            avail = Math.max(0, avail - unassignedHolds);
            updates.push({
              propertyId: targetPropertyId,
              roomTypeId: mapping.externalRoomTypeId,
              dateFrom: d,
              dateTo: d,
              availability: avail,
            });
          }
        }

        if (updates.length > 0) {
          const pushRes = await channexAdapter.pushAvailability({
            updates,
            apiKey: decryptedKey,
          });
          if (pushRes.ok) {
            channexPushedCount += pushRes.pushedCount;
            await db
              .update(otaChannelConnections)
              .set({ lastSyncedAt: new Date(), updatedAt: new Date() })
              .where(eq(otaChannelConnections.id, conn.id));
          }
        }
      }
    } catch {
      // Non-blocking: preserve local availability log even if Channex is temporarily unreachable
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
        channexPushedCount,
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
