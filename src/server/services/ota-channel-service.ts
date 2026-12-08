import { and, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  hotels,
  otaChannelConnections,
  otaReservations,
  otaRoomRateMappings,
  otaSyncLogs,
  roomAllocations,
  roomBlocks,
  roomCategories,
  roomRatePlans,
  rooms,
} from "@/lib/db/domain-schema";
import { decryptOtaSecret, encryptOtaSecret } from "@/lib/ota/crypto";
import {
  matchRatePlanForCategory,
  matchRoomCategoryByName,
} from "@/lib/ota/auto-mapper";
import type {
  AvailabilityUpdateItem,
  OtaBookingRevisionPayload,
  RateRestrictionUpdateItem,
} from "@/lib/ota/types";
import { hasPermission, hotelIdsForPermission } from "@/lib/permissions/access";
import { addDaysIso, computeRoomAvailabilityState, staysOverlap, todayIsoDate } from "@/lib/rooms/rules";
import { AppError } from "@/lib/utils/api";
import { channexAdapter, parseBookingRevisionData } from "@/server/integrations/channex/client";
import {
  countActiveRoomCategoriesByHotel,
  findChannelConnectionByChannexPropertyId,
  findChannelConnectionById,
  findRoomRateMappingById,
  getOtaSyncStatsForHotels,
  listChannelConnectionsByHotelIds,
  listRoomRateMappingsByHotelIds,
} from "@/server/repositories/ota-repository";
import { lockRoomRow } from "@/server/repositories/room-repository";
import { loadAccessContext } from "@/server/services/access-service";
import { writeAuditLog } from "@/server/services/audit-service";
import { assertCategoryCapacityForNewBooking } from "@/server/services/category-capacity-guard";
import { invalidateOtaLiveHoldsCache } from "@/server/services/ota-live-holds";
import { triggerOtaAvailabilityRecalculation } from "@/server/services/ota-sync-service";

async function requireActiveAccess(userId: string) {
  const access = await loadAccessContext(userId);
  if (!access || access.accountStatus !== "active") {
    throw new AppError(403, "FORBIDDEN", "Active account required.");
  }
  return access;
}

async function resolveAuthorizedHotelIds(userId: string, requestedHotelId?: string) {
  const access = await requireActiveAccess(userId);
  const allowed = hotelIdsForPermission(access, "hotels.view");

  if (requestedHotelId) {
    const canView =
      allowed === "all" ||
      allowed.includes(requestedHotelId) ||
      hasPermission(access, "channel_connections.view", requestedHotelId) ||
      hasPermission(access, "ota_sync.view", requestedHotelId);
    if (!canView) {
      throw new AppError(403, "FORBIDDEN", "You do not have access to this hotel's OTA channels.");
    }
    return { access, hotelIds: [requestedHotelId] };
  }

  if (allowed === "all") {
    const allRooms = await db
      .select({ hotelId: roomCategories.hotelId })
      .from(roomCategories)
      .groupBy(roomCategories.hotelId);
    const allConnections = await db
      .select({ hotelId: otaChannelConnections.hotelId })
      .from(otaChannelConnections)
      .groupBy(otaChannelConnections.hotelId);
    const ids = [...new Set([...allRooms.map((r) => r.hotelId), ...allConnections.map((c) => c.hotelId)])];
    return { access, hotelIds: ids };
  }

  return { access, hotelIds: allowed };
}

function assertHotelOtaWrite(
  access: Awaited<ReturnType<typeof requireActiveAccess>>,
  hotelId: string,
  action: "create" | "update" | "delete" = "update",
) {
  const allowed =
    hasPermission(access, `channel_connections.${action}`, hotelId) ||
    hasPermission(access, `room_rate_mapping.${action}`, hotelId) ||
    hasPermission(access, `ota_sync.${action}`, hotelId) ||
    hasPermission(access, "ota_sync.update", hotelId);
  if (!allowed) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to manage OTA channels.");
  }
}

export type ChannelConnectionDTO = {
  id: string;
  hotelId: string;
  provider: string;
  channelCode: string;
  channelName: string;
  externalPropertyId: string;
  channexPropertyId: string | null;
  channexChannelId: string | null;
  hasApiKey: boolean;
  commissionPercent: number;
  isSyncEnabled: boolean;
  status: "connected" | "sync_warning" | "disconnected" | "disabled";
  statusMessage: string | null;
  lastSyncedAt: string | null;
  mappedCategoriesCount: number;
  totalCategoriesCount: number;
  createdAt: string;
  updatedAt: string;
};

export type ChannelConnectionsOverview = {
  connections: ChannelConnectionDTO[];
  summary: {
    activeCount: number;
    totalCount: number;
    syncSuccessRate: number;
    updatesToday: number;
    lastGlobalSyncAt: string | null;
    alertsCount: number;
    firstAlertMessage: string | null;
  };
};

function normalizeChannelStatus(
  status: string,
): "connected" | "sync_warning" | "disconnected" | "disabled" {
  if (status === "active" || status === "connected") return "connected";
  if (status === "inactive" || status === "disabled") return "disabled";
  if (status === "error" || status === "sync_warning") return "sync_warning";
  return "disconnected";
}

export async function listAuthorizedChannelConnections(
  userId: string,
  hotelId?: string,
): Promise<ChannelConnectionsOverview> {
  const { hotelIds } = await resolveAuthorizedHotelIds(userId, hotelId);
  const [connections, mappings, categoryCounts, syncStats] = await Promise.all([
    listChannelConnectionsByHotelIds(hotelIds),
    listRoomRateMappingsByHotelIds(hotelIds),
    countActiveRoomCategoriesByHotel(hotelIds),
    getOtaSyncStatsForHotels(hotelIds),
  ]);

  const mappedByConnection = new Map<string, Set<string>>();
  for (const mapping of mappings) {
    if (!mapping.isActive || mapping.status === "disabled" || mapping.status === "unmapped") {
      continue;
    }
    let set = mappedByConnection.get(mapping.channelConnectionId);
    if (!set) {
      set = new Set();
      mappedByConnection.set(mapping.channelConnectionId, set);
    }
    set.add(mapping.roomCategoryId);
  }

  const dtos: ChannelConnectionDTO[] = connections.map((conn) => {
    const totalCategoriesCount = categoryCounts.get(conn.hotelId) ?? 0;
    const mappedCategoriesCount = mappedByConnection.get(conn.id)?.size ?? 0;
    return {
      id: conn.id,
      hotelId: conn.hotelId,
      provider: conn.provider,
      channelCode: conn.channelCode,
      channelName: conn.channelName,
      externalPropertyId: conn.externalPropertyId,
      channexPropertyId: conn.channexPropertyId,
      channexChannelId: conn.channexChannelId,
      hasApiKey: Boolean(conn.encryptedApiKey),
      commissionPercent: Number(conn.commissionPercent),
      isSyncEnabled: conn.isSyncEnabled,
      status: normalizeChannelStatus(conn.status),
      statusMessage: conn.statusMessage,
      lastSyncedAt: conn.lastSyncedAt ? conn.lastSyncedAt.toISOString() : null,
      mappedCategoriesCount,
      totalCategoriesCount,
      createdAt: conn.createdAt.toISOString(),
      updatedAt: conn.updatedAt.toISOString(),
    };
  });

  const activeCount = dtos.filter(
    (c) => c.isSyncEnabled && c.status !== "disabled" && c.status !== "disconnected",
  ).length;

  const warningConnections = dtos.filter(
    (c) =>
      c.status === "sync_warning" ||
      c.status === "disconnected" ||
      (c.isSyncEnabled && c.totalCategoriesCount > 0 && c.mappedCategoriesCount < c.totalCategoriesCount),
  );

  const alertsCount = warningConnections.length + syncStats.openConflicts;
  const firstWarning = warningConnections[0];
  const firstAlertMessage = firstWarning
    ? firstWarning.statusMessage ||
      `${firstWarning.channelName} ${firstWarning.totalCategoriesCount - firstWarning.mappedCategoriesCount} room type(s) unmapped`
    : syncStats.openConflicts > 0
      ? `${syncStats.openConflicts} open inventory sync conflict(s)`
      : "All channels healthy";

  const latestConnectionSync = dtos
    .map((c) => (c.lastSyncedAt ? new Date(c.lastSyncedAt).getTime() : 0))
    .reduce((max, t) => Math.max(max, t), 0);

  const syncStatsLastMs = syncStats.lastSyncAt
    ? new Date(syncStats.lastSyncAt).getTime()
    : 0;

  const latestSyncMs = Math.max(
    latestConnectionSync,
    Number.isNaN(syncStatsLastMs) ? 0 : syncStatsLastMs,
  );

  const syncSuccessRate =
    syncStats.updatesToday > 0
      ? Math.round((syncStats.successToday / syncStats.updatesToday) * 1000) / 10
      : 100;

  return {
    connections: dtos,
    summary: {
      activeCount,
      totalCount: dtos.length,
      syncSuccessRate,
      updatesToday: syncStats.updatesToday,
      lastGlobalSyncAt: latestSyncMs > 0 ? new Date(latestSyncMs).toISOString() : null,
      alertsCount,
      firstAlertMessage,
    },
  };
}

export async function createAuthorizedChannelConnection(
  userId: string,
  input: {
    hotelId: string;
    provider: string;
    channelCode: string;
    channelName: string;
    externalPropertyId: string;
    channexPropertyId?: string | null;
    channexChannelId?: string | null;
    apiKey?: string | null;
    commissionPercent: number;
    isSyncEnabled: boolean;
  },
) {
  const access = await requireActiveAccess(userId);
  assertHotelOtaWrite(access, input.hotelId, "create");

  const encryptedApiKey = input.apiKey?.trim() ? encryptOtaSecret(input.apiKey) : null;
  const targetPropertyId = input.channexPropertyId?.trim() || input.externalPropertyId;

  const testResult = await channexAdapter.testConnection({
    propertyId: targetPropertyId,
    apiKey: input.apiKey?.trim() || null,
  });

  const status = !input.isSyncEnabled
    ? "disabled"
    : testResult.ok
      ? "connected"
      : "sync_warning";

  let created;
  try {
    const [row] = await db
      .insert(otaChannelConnections)
      .values({
        hotelId: input.hotelId,
        provider: "channex",
        channelCode: input.channelCode.toUpperCase(),
        channelName: input.channelName,
        externalPropertyId: input.externalPropertyId,
        channexPropertyId: input.channexPropertyId?.trim() || null,
        channexChannelId: input.channexChannelId?.trim() || null,
        encryptedApiKey,
        commissionPercent: input.commissionPercent.toFixed(2),
        isSyncEnabled: input.isSyncEnabled,
        status,
        statusMessage: testResult.ok ? null : testResult.message,
        createdBy: userId,
      })
      .returning();
    created = row;
  } catch (error) {
    const pgCode =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : typeof error === "object" &&
            error !== null &&
            "cause" in error &&
            typeof (error as { cause?: { code?: unknown } }).cause?.code === "string"
          ? (error as { cause: { code: string } }).cause.code
          : "";
    if (pgCode === "23505") {
      throw new AppError(
        409,
        "CHANNEL_ALREADY_CONNECTED",
        `${input.channelName} is already connected for this hotel. Use Configure to edit it.`,
      );
    }
    throw error;
  }

  await writeAuditLog({
    userId,
    hotelId: input.hotelId,
    action: "ota_channel.created",
    entityType: "ota_channel_connection",
    entityId: created.id,
    metadata: {
      channelCode: created.channelCode,
      channelName: created.channelName,
      provider: created.provider,
      mode: testResult.mode,
    },
  });

  return { connection: created, connectionTest: testResult };
}

export async function updateAuthorizedChannelConnection(
  userId: string,
  connectionId: string,
  input: {
    channelName?: string;
    externalPropertyId?: string;
    channexPropertyId?: string | null;
    channexChannelId?: string | null;
    apiKey?: string | null;
    commissionPercent?: number;
    isSyncEnabled?: boolean;
    status?: "connected" | "sync_warning" | "disconnected" | "disabled";
    statusMessage?: string | null;
  },
) {
  const access = await requireActiveAccess(userId);
  const existing = await findChannelConnectionById(connectionId);
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Channel connection not found.");
  }
  assertHotelOtaWrite(access, existing.hotelId, "update");

  const nextIsSyncEnabled = input.isSyncEnabled ?? existing.isSyncEnabled;
  let nextStatus = input.status ?? existing.status;
  if (input.isSyncEnabled === false && !input.status) {
    nextStatus = "disabled";
  } else if (input.isSyncEnabled === true && existing.status === "disabled" && !input.status) {
    nextStatus = "connected";
  }

  const updateValues: Partial<typeof otaChannelConnections.$inferInsert> = {
    updatedAt: new Date(),
    isSyncEnabled: nextIsSyncEnabled,
    status: nextStatus,
  };

  if (input.channelName !== undefined) updateValues.channelName = input.channelName;
  if (input.externalPropertyId !== undefined) updateValues.externalPropertyId = input.externalPropertyId;
  if (input.channexPropertyId !== undefined) updateValues.channexPropertyId = input.channexPropertyId;
  if (input.channexChannelId !== undefined) updateValues.channexChannelId = input.channexChannelId;
  if (input.commissionPercent !== undefined) {
    updateValues.commissionPercent = input.commissionPercent.toFixed(2);
  }
  if (input.statusMessage !== undefined) updateValues.statusMessage = input.statusMessage;
  if (input.apiKey !== undefined && input.apiKey !== null && input.apiKey.trim().length > 0) {
    updateValues.encryptedApiKey = encryptOtaSecret(input.apiKey);
  }

  // Re-verify Channex credentials whenever Property ID or API key changes on an enabled channel
  const credentialsChanged =
    (input.externalPropertyId !== undefined &&
      input.externalPropertyId !== existing.externalPropertyId) ||
    (input.channexPropertyId !== undefined &&
      (input.channexPropertyId ?? null) !== (existing.channexPropertyId ?? null)) ||
    (input.apiKey !== undefined && input.apiKey !== null && input.apiKey.trim().length > 0);

  if (credentialsChanged && nextIsSyncEnabled && !input.status) {
    const effectiveChannexPropId =
      input.channexPropertyId !== undefined
        ? input.channexPropertyId?.trim() || null
        : existing.channexPropertyId;
    const effectiveExtPropId = input.externalPropertyId ?? existing.externalPropertyId;
    const targetPropertyId = effectiveChannexPropId || effectiveExtPropId;
    const effectiveApiKey =
      input.apiKey !== undefined && input.apiKey !== null && input.apiKey.trim().length > 0
        ? input.apiKey.trim()
        : decryptOtaSecret(existing.encryptedApiKey);

    const testResult = await channexAdapter.testConnection({
      propertyId: targetPropertyId,
      apiKey: effectiveApiKey,
    });
    updateValues.status = testResult.ok ? "connected" : "sync_warning";
    updateValues.statusMessage = testResult.ok ? null : testResult.message;
  }

  const [updated] = await db
    .update(otaChannelConnections)
    .set(updateValues)
    .where(eq(otaChannelConnections.id, connectionId))
    .returning();

  await writeAuditLog({
    userId,
    hotelId: existing.hotelId,
    action: "ota_channel.updated",
    entityType: "ota_channel_connection",
    entityId: connectionId,
    metadata: {
      channelName: updated.channelName,
      isSyncEnabled: updated.isSyncEnabled,
      status: updated.status,
    },
  });

  // When auto-sync is turned ON for a channel, trigger an immediate sync so it catches up
  if (!existing.isSyncEnabled && updated.isSyncEnabled && normalizeChannelStatus(updated.status) !== "disabled") {
    try {
      const synced = await executeChannelSync(updated, {
        daysAhead: 30,
        includeRates: true,
        triggeredBy: userId,
        triggerEvent: "channel_auto_sync_enabled",
      });
      return synced.connection;
    } catch {
      return updated;
    }
  }

  return updated;
}

export async function deleteAuthorizedChannelConnection(userId: string, connectionId: string) {
  const access = await requireActiveAccess(userId);
  const existing = await findChannelConnectionById(connectionId);
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Channel connection not found.");
  }
  assertHotelOtaWrite(access, existing.hotelId, "delete");

  await db.delete(otaChannelConnections).where(eq(otaChannelConnections.id, connectionId));

  await writeAuditLog({
    userId,
    hotelId: existing.hotelId,
    action: "ota_channel.deleted",
    entityType: "ota_channel_connection",
    entityId: connectionId,
    metadata: { channelName: existing.channelName, channelCode: existing.channelCode },
  });

  return { deletedId: connectionId };
}

function resolveWeekdayWeekendRateForDate(
  date: string,
  linkedPlan: typeof roomRatePlans.$inferSelect | undefined,
  categoryPlans: Array<typeof roomRatePlans.$inferSelect>,
  categoryBaseRate: number,
): number {
  const dayOfWeek = new Date(`${date}T00:00:00Z`).getUTCDay();
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 5 || dayOfWeek === 6;

  // Prefer the linked plan if active on this date, else any active plan covering this date.
  // Never fall back to an expired seasonal plan when a valid categoryBaseRate exists.
  const activePlanForDate =
    (linkedPlan && linkedPlan.effectiveFrom <= date && linkedPlan.effectiveUntil >= date
      ? linkedPlan
      : undefined) ??
    categoryPlans.find((rp) => rp.effectiveFrom <= date && rp.effectiveUntil >= date);

  const effectivePlan =
    activePlanForDate ?? (categoryBaseRate > 0 ? undefined : (linkedPlan ?? categoryPlans[0]));

  if (effectivePlan) {
    const weekend = Number(effectivePlan.weekendRate);
    const weekday = Number(effectivePlan.weekdayRate);
    // Push ONLY weekday and weekend rates to OTA (never corporateRate)
    return isWeekend && weekend > 0 ? weekend : weekday;
  }

  return categoryBaseRate;
}

/**
 * Internal helper that computes date-by-date availability and rates for all active
 * mappings of a channel connection and pushes them to Channex (live or simulated).
 */
async function executeChannelSync(
  connection: typeof otaChannelConnections.$inferSelect,
  options: {
    daysAhead?: number;
    includeRates?: boolean;
    triggeredBy?: string | null;
    triggerEvent?: string;
  } = {},
) {
  const daysAhead = options.daysAhead ?? 30;
  const includeRates = options.includeRates ?? true;
  const triggeredBy = options.triggeredBy ?? null;
  const startDate = todayIsoDate();
  const decryptedKey = decryptOtaSecret(connection.encryptedApiKey);
  const targetPropertyId = connection.channexPropertyId || connection.externalPropertyId;

  const [
    mappings,
    hotelRooms,
    activeBlocks,
    activeAllocations,
    unassignedOtaReservations,
    ratePlans,
    categories,
  ] = await Promise.all([
      db
        .select()
        .from(otaRoomRateMappings)
        .where(
          and(
            eq(otaRoomRateMappings.channelConnectionId, connection.id),
            eq(otaRoomRateMappings.isActive, true),
          ),
        ),
      db
        .select({
          id: rooms.id,
          categoryId: rooms.categoryId,
          status: rooms.status,
          isActive: rooms.isActive,
        })
        .from(rooms)
        .where(eq(rooms.hotelId, connection.hotelId)),
      db
        .select({
          roomId: roomBlocks.roomId,
          startDate: roomBlocks.startDate,
          endDate: roomBlocks.endDate,
          status: roomBlocks.status,
        })
        .from(roomBlocks)
        .where(and(eq(roomBlocks.hotelId, connection.hotelId), eq(roomBlocks.status, "active"))),
      db
        .select({
          roomId: roomAllocations.roomId,
          checkInDate: roomAllocations.checkInDate,
          checkOutDate: roomAllocations.checkOutDate,
          status: roomAllocations.status,
        })
        .from(roomAllocations)
        .where(eq(roomAllocations.hotelId, connection.hotelId)),
      db
        .select({
          roomCategoryId: otaReservations.roomCategoryId,
          checkInDate: otaReservations.checkInDate,
          checkOutDate: otaReservations.checkOutDate,
        })
        .from(otaReservations)
        .where(
          and(
            eq(otaReservations.hotelId, connection.hotelId),
            isNull(otaReservations.allocationId),
            ne(otaReservations.bookingStatus, "cancelled"),
          ),
        ),
      db
        .select()
        .from(roomRatePlans)
        .where(and(eq(roomRatePlans.hotelId, connection.hotelId), eq(roomRatePlans.status, "active"))),
      db
        .select()
        .from(roomCategories)
        .where(eq(roomCategories.hotelId, connection.hotelId)),
    ]);

  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const ratePlanById = new Map(ratePlans.map((rp) => [rp.id, rp]));
  const availabilityUpdates: AvailabilityUpdateItem[] = [];
  const rateUpdates: RateRestrictionUpdateItem[] = [];

  let totalTodayAvailable = 0;
  const updatedRoomTypeIds = new Set<string>();
  const pushedAvailabilityRoomTypeIds = new Set<string>();

  for (const mapping of mappings) {
    const categoryRooms = hotelRooms.filter((r) => r.categoryId === mapping.roomCategoryId);
    const activePhysicalCount = categoryRooms.filter((r) => r.isActive).length;
    if (activePhysicalCount > 0 && !updatedRoomTypeIds.has(mapping.externalRoomTypeId)) {
      updatedRoomTypeIds.add(mapping.externalRoomTypeId);
      await channexAdapter
        .updateRoomTypeCount({
          roomTypeId: mapping.externalRoomTypeId,
          countOfRooms: activePhysicalCount,
          apiKey: decryptedKey,
        })
        .catch(() => undefined);
    }

    const shouldPushAvailabilityForRoomType = !pushedAvailabilityRoomTypeIds.has(
      mapping.externalRoomTypeId,
    );
    if (shouldPushAvailabilityForRoomType) {
      pushedAvailabilityRoomTypeIds.add(mapping.externalRoomTypeId);
    }

    const category = categoryById.get(mapping.roomCategoryId);
    const ratePlan = mapping.ratePlanId ? ratePlanById.get(mapping.ratePlanId) : undefined;
    const categoryPlans = ratePlans.filter((rp) => rp.roomCategoryId === mapping.roomCategoryId);
    const markupMultiplier = 1 + Number(mapping.markupPercent) / 100;

    for (let offset = 0; offset < daysAhead; offset += 1) {
      const date = addDaysIso(startDate, offset);
      const nextDate = addDaysIso(date, 1);

      if (shouldPushAvailabilityForRoomType) {
        let availableCount = 0;
        for (const room of categoryRooms) {
          const state = computeRoomAvailabilityState(
            room,
            date,
            nextDate,
            activeAllocations,
            activeBlocks,
            startDate,
          );
          if (state === "available") availableCount += 1;
        }

        const unassignedOtaHolds = unassignedOtaReservations.filter(
          (res) =>
            res.roomCategoryId === mapping.roomCategoryId &&
            staysOverlap(res.checkInDate, res.checkOutDate, date, nextDate),
        ).length;
        availableCount = Math.max(0, availableCount - unassignedOtaHolds);

        if (offset === 0) totalTodayAvailable += availableCount;

        availabilityUpdates.push({
          propertyId: targetPropertyId,
          roomTypeId: mapping.externalRoomTypeId,
          dateFrom: date,
          dateTo: date,
          availability: availableCount,
        });
      }

      if (includeRates) {
        const baseNumeric = resolveWeekdayWeekendRateForDate(
          date,
          ratePlan,
          categoryPlans,
          Number(category?.baseRate ?? 0),
        );
        if (baseNumeric > 0) {
          const finalRate = Math.max(1, baseNumeric * markupMultiplier).toFixed(2);
          rateUpdates.push({
            propertyId: targetPropertyId,
            ratePlanId: mapping.externalRatePlanId,
            dateFrom: date,
            dateTo: date,
            rate: finalRate,
          });
        }
      }
    }
  }

  const availResult = await channexAdapter.pushAvailability({
    updates: availabilityUpdates,
    apiKey: decryptedKey,
  });

  const rateResult = includeRates
    ? await channexAdapter.pushRates({
        updates: rateUpdates,
        apiKey: decryptedKey,
      })
    : { ok: true, mode: availResult.mode, httpStatus: 200, message: "Rates skipped", pushedCount: 0 };

  const allOk = availResult.ok && rateResult.ok;
  const now = new Date();
  const nextStatus = !connection.isSyncEnabled
    ? "disabled"
    : allOk
      ? mappings.length === 0
        ? "sync_warning"
        : "connected"
      : "sync_warning";

  const statusMessage = !allOk
    ? availResult.ok
      ? rateResult.message
      : availResult.message
    : mappings.length === 0
      ? `${connection.channelName} has no mapped room categories`
      : null;

  const [updatedConnection] = await db
    .update(otaChannelConnections)
    .set({
      lastSyncedAt: now,
      status: nextStatus,
      statusMessage,
      updatedAt: now,
    })
    .where(eq(otaChannelConnections.id, connection.id))
    .returning();

  const [syncLog] = await db
    .insert(otaSyncLogs)
    .values({
      hotelId: connection.hotelId,
      channelName: connection.channelName,
      triggerEvent: options.triggerEvent ?? `channex_${availResult.mode}_ari_push`,
      status: allOk ? "success" : "failed",
      centralAvailableCount: totalTodayAvailable,
      otaReportedCount: totalTodayAvailable,
      conflictDetails: allOk ? null : statusMessage,
      conflictStatus: allOk ? null : "open",
      triggeredBy,
      payload: {
        provider: connection.provider,
        mode: availResult.mode,
        daysAhead,
        availabilityUpdatesCount: availabilityUpdates.length,
        rateUpdatesCount: rateUpdates.length,
        availabilityMessage: availResult.message,
        rateMessage: rateResult.message,
      },
    })
    .returning();

  await writeAuditLog({
    userId: triggeredBy,
    hotelId: connection.hotelId,
    action: allOk ? "ota_channel.sync_success" : "ota_channel.sync_failed",
    entityType: "ota_channel_connection",
    entityId: connection.id,
    metadata: {
      channelName: connection.channelName,
      mode: availResult.mode,
      triggerEvent: options.triggerEvent ?? "manual_sync",
      availabilityPushed: availResult.pushedCount,
      ratesPushed: rateResult.pushedCount,
    },
  });

  return {
    connection: updatedConnection,
    syncLog,
    availabilityResult: availResult,
    rateResult,
  };
}

export async function syncAuthorizedChannel(
  userId: string,
  connectionId: string,
  options: { daysAhead?: number; includeRates?: boolean } = {},
) {
  const access = await requireActiveAccess(userId);
  const connection = await findChannelConnectionById(connectionId);
  if (!connection) {
    throw new AppError(404, "NOT_FOUND", "Channel connection not found.");
  }
  assertHotelOtaWrite(access, connection.hotelId, "update");
  return executeChannelSync(connection, { ...options, triggeredBy: userId });
}

/**
 * Event-driven auto-sync helper: pushes availability and/or rates to all enabled
 * channel connections for a hotel whenever rate plans or channel settings change.
 * Never throws so primary business workflows are never disrupted.
 */
export async function autoSyncHotelChannels(input: {
  hotelId: string;
  triggerEvent: string;
  triggeredBy?: string | null;
  daysAhead?: number;
  includeRates?: boolean;
}) {
  try {
    const connections = await listChannelConnectionsByHotelIds([input.hotelId]);
    const enabled = connections.filter(
      (c) => c.isSyncEnabled && normalizeChannelStatus(c.status) !== "disabled",
    );
    let syncedCount = 0;
    for (const conn of enabled) {
      await executeChannelSync(conn, {
        daysAhead: input.daysAhead ?? 30,
        includeRates: input.includeRates ?? true,
        triggeredBy: input.triggeredBy ?? null,
        triggerEvent: input.triggerEvent,
      });
      syncedCount += 1;
    }
    return { syncedCount };
  } catch {
    return { syncedCount: 0 };
  }
}

/**
 * Runs scheduled or periodic two-way auto-sync across enabled channel connections:
 * pushes availability + rates and optionally pulls unacknowledged Channex bookings.
 */
export async function runAutoSyncCycle(input: {
  hotelIds?: string[];
  daysAhead?: number;
  includeRates?: boolean;
  pullBookings?: boolean;
  onlyStaleSeconds?: number;
  triggeredBy?: string | null;
}) {
  const allConnections =
    input.hotelIds && input.hotelIds.length > 0
      ? await listChannelConnectionsByHotelIds(input.hotelIds)
      : await db.select().from(otaChannelConnections);

  const nowMs = Date.now();
  const minStaleMs = (input.onlyStaleSeconds ?? 0) * 1000;

  const eligible = allConnections.filter((conn) => {
    if (!conn.isSyncEnabled || normalizeChannelStatus(conn.status) === "disabled") {
      return false;
    }
    if (minStaleMs > 0 && conn.lastSyncedAt) {
      const ageMs = nowMs - conn.lastSyncedAt.getTime();
      if (ageMs < minStaleMs) return false;
    }
    return true;
  });

  let syncedCount = 0;
  let failedCount = 0;
  const skippedCount = allConnections.length - eligible.length;

  for (const conn of eligible) {
    try {
      const res = await executeChannelSync(conn, {
        daysAhead: input.daysAhead ?? 30,
        includeRates: input.includeRates ?? true,
        triggeredBy: input.triggeredBy ?? null,
        triggerEvent: "auto_sync_scheduled",
      });
      if (res.availabilityResult.ok && res.rateResult.ok) {
        syncedCount += 1;
      } else {
        failedCount += 1;
      }
    } catch {
      failedCount += 1;
    }
  }

  let bookingsPulled = 0;
  let bookingsIngested = 0;
  if (input.pullBookings !== false && eligible.length > 0) {
    try {
      const allowedProps = new Set(
        eligible.flatMap((c) => [c.channexPropertyId, c.externalPropertyId].filter(Boolean)),
      );
      const decryptedKey = decryptOtaSecret(eligible[0].encryptedApiKey);
      const feed = await channexAdapter.fetchBookingRevisionsFeed({ apiKey: decryptedKey });
      bookingsPulled = feed.revisions.length;
      for (const rev of feed.revisions) {
        if (!allowedProps.has(rev.propertyId)) continue;
        try {
          await ingestChannexBookingWebhook({
            event: `booking_${rev.status}`,
            propertyId: rev.propertyId,
            revisionId: rev.revisionId,
            bookingId: rev.bookingId,
            payload: rev.raw,
          });
          bookingsIngested += 1;
        } catch {
          // Individual revision failures are isolated so remaining bookings still process
        }
      }
    } catch {
      // Feed errors do not fail the auto-sync response
    }
  }

  return {
    syncedCount,
    failedCount,
    skippedCount,
    bookingsPulled,
    bookingsIngested,
    ranAt: new Date().toISOString(),
  };
}

export async function runAuthorizedAutoSync(
  userId: string,
  input: {
    hotelId?: string;
    daysAhead?: number;
    includeRates?: boolean;
    pullBookings?: boolean;
    onlyStaleSeconds?: number;
  },
) {
  const { access, hotelIds } = await resolveAuthorizedHotelIds(userId, input.hotelId);
  for (const hId of hotelIds) {
    assertHotelOtaWrite(access, hId, "update");
  }
  return runAutoSyncCycle({
    hotelIds,
    daysAhead: input.daysAhead,
    includeRates: input.includeRates,
    pullBookings: input.pullBookings,
    onlyStaleSeconds: input.onlyStaleSeconds,
    triggeredBy: userId,
  });
}

export async function syncAllAuthorizedChannels(
  userId: string,
  hotelId: string,
  options: { daysAhead?: number; includeRates?: boolean } = {},
) {
  const access = await requireActiveAccess(userId);
  assertHotelOtaWrite(access, hotelId, "update");

  const connections = await listChannelConnectionsByHotelIds([hotelId]);
  const enabled = connections.filter((c) => c.isSyncEnabled && c.status !== "disabled");

  const results = [];
  for (const conn of enabled) {
    const res = await syncAuthorizedChannel(userId, conn.id, options);
    results.push(res);
  }

  return { syncedCount: results.length, results };
}

export async function listAuthorizedRoomRateMappings(
  userId: string,
  hotelId?: string,
  channelConnectionId?: string,
) {
  const { hotelIds } = await resolveAuthorizedHotelIds(userId, hotelId);
  return listRoomRateMappingsByHotelIds(hotelIds, channelConnectionId);
}

export async function createAuthorizedRoomRateMapping(
  userId: string,
  input: {
    hotelId: string;
    channelConnectionId: string;
    roomCategoryId: string;
    ratePlanId?: string | null;
    externalRoomTypeId: string;
    externalRoomTypeName: string;
    externalRatePlanId: string;
    externalRatePlanName: string;
    markupPercent: number;
    status: "mapped" | "review_rate" | "unmapped" | "disabled";
    isActive: boolean;
  },
) {
  const access = await requireActiveAccess(userId);
  assertHotelOtaWrite(access, input.hotelId, "create");

  // Validate connection, category, and optional rate plan belong to the target hotel
  const [connRow, catRow, duplicateRow] = await Promise.all([
    db
      .select({ id: otaChannelConnections.id })
      .from(otaChannelConnections)
      .where(
        and(
          eq(otaChannelConnections.id, input.channelConnectionId),
          eq(otaChannelConnections.hotelId, input.hotelId),
        ),
      )
      .limit(1),
    db
      .select({ id: roomCategories.id })
      .from(roomCategories)
      .where(
        and(
          eq(roomCategories.id, input.roomCategoryId),
          eq(roomCategories.hotelId, input.hotelId),
        ),
      )
      .limit(1),
    db
      .select({ id: otaRoomRateMappings.id })
      .from(otaRoomRateMappings)
      .where(
        and(
          eq(otaRoomRateMappings.channelConnectionId, input.channelConnectionId),
          eq(otaRoomRateMappings.externalRoomTypeId, input.externalRoomTypeId),
          eq(otaRoomRateMappings.externalRatePlanId, input.externalRatePlanId),
        ),
      )
      .limit(1),
  ]);

  if (connRow.length === 0) {
    throw new AppError(404, "CONNECTION_NOT_FOUND", "Selected OTA channel connection does not belong to this hotel.");
  }
  if (catRow.length === 0) {
    throw new AppError(404, "CATEGORY_NOT_FOUND", "Selected room category does not belong to this hotel.");
  }
  if (duplicateRow.length > 0) {
    throw new AppError(
      409,
      "DUPLICATE_MAPPING",
      "This Channex Room Type and Rate Plan combination is already mapped on this channel.",
    );
  }

  if (input.ratePlanId) {
    const [rpRow] = await db
      .select({ id: roomRatePlans.id })
      .from(roomRatePlans)
      .where(
        and(
          eq(roomRatePlans.id, input.ratePlanId),
          eq(roomRatePlans.hotelId, input.hotelId),
        ),
      )
      .limit(1);
    if (!rpRow) {
      throw new AppError(404, "RATE_PLAN_NOT_FOUND", "Selected PMS rate plan does not belong to this hotel.");
    }
  }

  const [created] = await db
    .insert(otaRoomRateMappings)
    .values({
      hotelId: input.hotelId,
      channelConnectionId: input.channelConnectionId,
      roomCategoryId: input.roomCategoryId,
      ratePlanId: input.ratePlanId ?? null,
      externalRoomTypeId: input.externalRoomTypeId,
      externalRoomTypeName: input.externalRoomTypeName,
      externalRatePlanId: input.externalRatePlanId,
      externalRatePlanName: input.externalRatePlanName,
      markupPercent: input.markupPercent.toFixed(2),
      status: input.status,
      isActive: input.isActive,
    })
    .returning();

  await writeAuditLog({
    userId,
    hotelId: input.hotelId,
    action: "ota_mapping.created",
    entityType: "ota_room_rate_mapping",
    entityId: created.id,
    metadata: {
      channelConnectionId: created.channelConnectionId,
      roomCategoryId: created.roomCategoryId,
      ratePlanId: created.ratePlanId,
      externalRoomTypeId: created.externalRoomTypeId,
    },
  });

  if (created.isActive) {
    await autoSyncHotelChannels({
      hotelId: input.hotelId,
      triggerEvent: "mapping_created_auto_sync",
      triggeredBy: userId,
      includeRates: true,
    }).catch(() => undefined);
  }

  return created;
}

export async function updateAuthorizedRoomRateMapping(
  userId: string,
  mappingId: string,
  input: {
    ratePlanId?: string | null;
    externalRoomTypeId?: string;
    externalRoomTypeName?: string;
    externalRatePlanId?: string;
    externalRatePlanName?: string;
    markupPercent?: number;
    status?: "mapped" | "review_rate" | "unmapped" | "disabled";
    isActive?: boolean;
  },
) {
  const access = await requireActiveAccess(userId);
  const existing = await findRoomRateMappingById(mappingId);
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Room & rate mapping not found.");
  }
  assertHotelOtaWrite(access, existing.hotelId, "update");

  const [updated] = await db
    .update(otaRoomRateMappings)
    .set({
      ...(input.ratePlanId !== undefined ? { ratePlanId: input.ratePlanId } : {}),
      ...(input.externalRoomTypeId !== undefined
        ? { externalRoomTypeId: input.externalRoomTypeId }
        : {}),
      ...(input.externalRoomTypeName !== undefined
        ? { externalRoomTypeName: input.externalRoomTypeName }
        : {}),
      ...(input.externalRatePlanId !== undefined
        ? { externalRatePlanId: input.externalRatePlanId }
        : {}),
      ...(input.externalRatePlanName !== undefined
        ? { externalRatePlanName: input.externalRatePlanName }
        : {}),
      ...(input.markupPercent !== undefined
        ? { markupPercent: input.markupPercent.toFixed(2) }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      updatedAt: new Date(),
    })
    .where(eq(otaRoomRateMappings.id, mappingId))
    .returning();

  if (updated.isActive) {
    await autoSyncHotelChannels({
      hotelId: existing.hotelId,
      triggerEvent: "mapping_updated_auto_sync",
      triggeredBy: userId,
      includeRates: true,
    });
  }

  return updated;
}

export async function deleteAuthorizedRoomRateMapping(userId: string, mappingId: string) {
  const access = await requireActiveAccess(userId);
  const existing = await findRoomRateMappingById(mappingId);
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Room & rate mapping not found.");
  }
  assertHotelOtaWrite(access, existing.hotelId, "delete");

  await db.delete(otaRoomRateMappings).where(eq(otaRoomRateMappings.id, mappingId));
  return { deletedId: mappingId };
}

export async function listChannexPropertiesForUser(userId: string) {
  await requireActiveAccess(userId);
  return channexAdapter.listProperties();
}

export async function provisionChannexPropertyForHotel(userId: string, hotelId: string) {
  const access = await requireActiveAccess(userId);
  assertHotelOtaWrite(access, hotelId, "create");

  const [hotel] = await db.select().from(hotels).where(eq(hotels.id, hotelId)).limit(1);
  if (!hotel) {
    throw new AppError(404, "HOTEL_NOT_FOUND", "Hotel not found.");
  }

  // Check if Channex already has a property with the exact same name
  const existing = await channexAdapter.listProperties();
  const matched = existing.properties.find(
    (p) => p.title.trim().toLowerCase() === hotel.name.trim().toLowerCase(),
  );
  if (matched) {
    return {
      ok: true,
      mode: existing.mode,
      propertyId: matched.id,
      title: matched.title,
      alreadyExisted: true,
      message: `Found existing Channex property "${matched.title}".`,
    };
  }

  const created = await channexAdapter.createProperty({
    title: hotel.name,
    email: hotel.email,
    phone: hotel.phone,
    address: hotel.address,
    currency: "INR",
    country: "IN",
    timezone: "Asia/Kolkata",
  });

  if (!created.ok || !created.id) {
    throw new AppError(502, "CHANNEX_PROPERTY_CREATE_FAILED", created.message);
  }

  await writeAuditLog({
    userId,
    hotelId,
    action: "ota_channel.channex_property_created",
    entityType: "hotel",
    entityId: hotelId,
    metadata: {
      channexPropertyId: created.id,
      title: created.title,
      mode: created.mode,
    },
  });

  return {
    ok: true,
    mode: created.mode,
    propertyId: created.id,
    title: created.title,
    alreadyExisted: false,
    message: created.message,
  };
}

/**
 * 1-Click non-technical onboarding for a hotel:
 * 1) Finds or creates the hotel property in Channex
 * 2) Creates or updates the channel connection in VCONVENTION
 * 3) Pushes all Room Categories, physical Room Inventory counts, and Room Pricing plans
 * 4) Maps all categories and pushes 30-day live availability & nightly rates
 */
export async function quickConnectHotelToChannex(
  userId: string,
  input: {
    hotelId: string;
    channelCode?: string;
    channelName?: string;
    commissionPercent?: number;
  },
) {
  const access = await requireActiveAccess(userId);
  assertHotelOtaWrite(access, input.hotelId, "create");

  const channelCode = (input.channelCode ?? "CHX").toUpperCase();
  const channelName = input.channelName?.trim() || "Channex (All Connected OTAs)";
  const commissionPercent = input.commissionPercent ?? 15;

  // Step 1: Provision or find existing property in Channex
  const propResult = await provisionChannexPropertyForHotel(userId, input.hotelId);
  const propertyId = propResult.propertyId;

  // Step 2: Create or update the channel connection row
  const existingRows = await db
    .select()
    .from(otaChannelConnections)
    .where(
      and(
        eq(otaChannelConnections.hotelId, input.hotelId),
        eq(otaChannelConnections.channelCode, channelCode),
      ),
    )
    .limit(1);

  let connectionId: string;
  if (existingRows[0]) {
    const [updated] = await db
      .update(otaChannelConnections)
      .set({
        channelName,
        externalPropertyId: propertyId,
        channexPropertyId: propertyId,
        commissionPercent: commissionPercent.toFixed(2),
        isSyncEnabled: true,
        status: "connected",
        statusMessage: null,
        updatedAt: new Date(),
      })
      .where(eq(otaChannelConnections.id, existingRows[0].id))
      .returning();
    connectionId = updated.id;
  } else {
    const [created] = await db
      .insert(otaChannelConnections)
      .values({
        hotelId: input.hotelId,
        provider: "channex",
        channelCode,
        channelName,
        externalPropertyId: propertyId,
        channexPropertyId: propertyId,
        commissionPercent: commissionPercent.toFixed(2),
        isSyncEnabled: true,
        status: "connected",
        statusMessage: null,
        createdBy: userId,
      })
      .returning();
    connectionId = created.id;
  }

  // Step 3 & 4: Push Room Categories, Inventory, Pricing -> Auto-Map -> Sync 30-day Availability & Rates
  const pushResult = await pushLocalCatalogToChannex(userId, connectionId, { daysAhead: 30 });

  return {
    connectionId,
    propertyId,
    propertyTitle: propResult.title,
    mode: pushResult.mode,
    mappedCount: pushResult.mappedCount,
    createdRoomTypes: pushResult.createdRoomTypes,
    createdRatePlans: pushResult.createdRatePlans,
    availabilityPushed: pushResult.syncResult?.availabilityResult?.pushedCount ?? 0,
    ratesPushed: pushResult.syncResult?.rateResult?.pushedCount ?? 0,
    errors: pushResult.errors,
  };
}

export async function pullExternalListingsForConnection(userId: string, connectionId: string) {
  const access = await requireActiveAccess(userId);
  const connection = await findChannelConnectionById(connectionId);
  if (!connection) {
    throw new AppError(404, "NOT_FOUND", "Channel connection not found.");
  }
  assertHotelOtaWrite(access, connection.hotelId, "update");

  const decryptedKey = decryptOtaSecret(connection.encryptedApiKey);
  const targetPropertyId = connection.channexPropertyId || connection.externalPropertyId;
  return channexAdapter.fetchExternalListings({
    propertyId: targetPropertyId,
    apiKey: decryptedKey,
  });
}

function mapMealPlanToChannex(mealPlan: string | null | undefined): "none" | "breakfast" | "half_board" {
  const normalized = (mealPlan ?? "").toLowerCase();
  if (normalized === "cp") return "breakfast";
  if (normalized === "map") return "half_board";
  return "none";
}

/**
 * Pulls VCONVENTION's active Room Categories, physical Room Inventory counts, and
 * Room Pricing plans, provisions any missing Room Types & Rate Plans in Channex,
 * saves the Room & Rate Mappings automatically, and pushes 30-day availability & rates.
 */
export async function pushLocalCatalogToChannex(
  userId: string,
  connectionId: string,
  options: { daysAhead?: number } = {},
) {
  const access = await requireActiveAccess(userId);
  const connection = await findChannelConnectionById(connectionId);
  if (!connection) {
    throw new AppError(404, "NOT_FOUND", "Channel connection not found.");
  }
  assertHotelOtaWrite(access, connection.hotelId, "update");

  const decryptedKey = decryptOtaSecret(connection.encryptedApiKey);
  const targetPropertyId = connection.channexPropertyId || connection.externalPropertyId;

  const [categories, hotelRooms, ratePlans, existingMappings, existingExternal, existingRoomTypes] =
    await Promise.all([
      db
        .select()
        .from(roomCategories)
        .where(
          and(eq(roomCategories.hotelId, connection.hotelId), eq(roomCategories.status, "active")),
        ),
      db
        .select({ id: rooms.id, categoryId: rooms.categoryId, isActive: rooms.isActive })
        .from(rooms)
        .where(and(eq(rooms.hotelId, connection.hotelId), eq(rooms.isActive, true))),
      db
        .select()
        .from(roomRatePlans)
        .where(
          and(eq(roomRatePlans.hotelId, connection.hotelId), eq(roomRatePlans.status, "active")),
        ),
      db
        .select()
        .from(otaRoomRateMappings)
        .where(eq(otaRoomRateMappings.channelConnectionId, connection.id)),
      channexAdapter.fetchExternalListings({
        propertyId: targetPropertyId,
        apiKey: decryptedKey,
      }),
      channexAdapter.listRoomTypes({
        propertyId: targetPropertyId,
        apiKey: decryptedKey,
      }),
    ]);

  if (categories.length === 0) {
    throw new AppError(
      400,
      "NO_ROOM_CATEGORIES",
      "Add at least one active Room Category before pushing to Channex.",
    );
  }

  // Index ONLY verified Channex room types & rate plans actually belonging to targetPropertyId
  const verifiedRoomTypeById = new Map<string, { id: string; name: string }>();
  const externalRoomTypeByTitle = new Map<string, { id: string; name: string }>();
  const externalRatePlanByKey = new Map<string, { id: string; name: string }>();

  for (const rt of existingRoomTypes.roomTypes) {
    const entry = { id: rt.id, name: rt.title };
    verifiedRoomTypeById.set(rt.id, entry);
    externalRoomTypeByTitle.set(rt.title.trim().toLowerCase(), entry);
  }

  const verifiedRatePlanIds = new Set<string>();
  for (const listing of existingExternal.listings) {
    if (existingExternal.mode === "simulated" || verifiedRoomTypeById.has(listing.externalRoomTypeId)) {
      verifiedRatePlanIds.add(listing.externalRatePlanId);
      externalRoomTypeByTitle.set(listing.externalRoomTypeName.trim().toLowerCase(), {
        id: listing.externalRoomTypeId,
        name: listing.externalRoomTypeName,
      });
      externalRatePlanByKey.set(
        `${listing.externalRoomTypeId}::${listing.externalRatePlanName.trim().toLowerCase()}`,
        {
          id: listing.externalRatePlanId,
          name: listing.externalRatePlanName,
        },
      );
    }
  }

  let createdRoomTypes = 0;
  let createdRatePlans = 0;
  let mappedCount = 0;
  const errors: string[] = [];

  for (const category of categories) {
    const physicalCount = hotelRooms.filter((r) => r.categoryId === category.id).length;
    const countOfRooms = Math.max(1, physicalCount || category.totalRooms || 1);

    // 1. Resolve ONLY a verified Channex Room Type for this property, or create a new one
    let extRoom = externalRoomTypeByTitle.get(category.name.trim().toLowerCase());
    if (!extRoom) {
      const existingCatMap = existingMappings.find((m) => m.roomCategoryId === category.id);
      if (existingCatMap && verifiedRoomTypeById.has(existingCatMap.externalRoomTypeId)) {
        extRoom = verifiedRoomTypeById.get(existingCatMap.externalRoomTypeId);
      }
    }

    if (!extRoom) {
      const createdRt = await channexAdapter.createRoomType({
        propertyId: targetPropertyId,
        title: category.name,
        countOfRooms,
        occAdults: category.maxAdults,
        occChildren: category.maxChildren,
        apiKey: decryptedKey,
      });
      if (!createdRt.ok || !createdRt.id) {
        errors.push(createdRt.message);
        continue;
      }
      extRoom = { id: createdRt.id, name: category.name };
      verifiedRoomTypeById.set(createdRt.id, extRoom);
      externalRoomTypeByTitle.set(category.name.trim().toLowerCase(), extRoom);
      createdRoomTypes += 1;
    }

    // 2. Push ONE clean Weekday/Weekend OTA rate plan per category (never corporate/duplicate plans)
    const today = todayIsoDate();
    const categoryPlans = ratePlans.filter((rp) => rp.roomCategoryId === category.id);
    const primaryPlan =
      categoryPlans.find((rp) => rp.effectiveFrom <= today && rp.effectiveUntil >= today) ??
      categoryPlans[0] ??
      null;

    const plansToPush = [
      {
        ratePlanId: primaryPlan?.id ?? null,
        title: `${category.name} Standard Rate (BAR)`,
        rate: Math.max(
          1,
          primaryPlan && Number(primaryPlan.weekdayRate) > 0
            ? Number(primaryPlan.weekdayRate)
            : Number(category.baseRate),
        ),
        mealType: mapMealPlanToChannex(primaryPlan?.defaultMealPlan),
      },
    ];

    for (const plan of plansToPush) {
      const rpKey = `${extRoom.id}::${plan.title.trim().toLowerCase()}`;
      let extRp = externalRatePlanByKey.get(rpKey);

      if (!extRp) {
        const createdRp = await channexAdapter.createRatePlan({
          propertyId: targetPropertyId,
          roomTypeId: extRoom.id,
          title: plan.title,
          currency: "INR",
          mealType: plan.mealType,
          occupancy: category.maxAdults,
          rate: plan.rate,
          apiKey: decryptedKey,
        });
        if (!createdRp.ok || !createdRp.id) {
          errors.push(createdRp.message);
          continue;
        }
        extRp = { id: createdRp.id, name: plan.title };
        externalRatePlanByKey.set(rpKey, extRp);
        createdRatePlans += 1;
      }

      // 3. Upsert mapping in ota_room_rate_mappings (replacing any stale mapping whose room type OR rate plan was deleted in Channex)
      const alreadyMapped = existingMappings.find(
        (m) =>
          m.roomCategoryId === category.id &&
          (m.externalRatePlanId === extRp!.id ||
            !verifiedRoomTypeById.has(m.externalRoomTypeId) ||
            !verifiedRatePlanIds.has(m.externalRatePlanId)),
      );

      if (alreadyMapped) {
        await db
          .update(otaRoomRateMappings)
          .set({
            ratePlanId: plan.ratePlanId,
            externalRoomTypeId: extRoom.id,
            externalRoomTypeName: extRoom.name,
            externalRatePlanId: extRp.id,
            externalRatePlanName: extRp.name,
            status: "mapped",
            isActive: true,
            updatedAt: new Date(),
          })
          .where(eq(otaRoomRateMappings.id, alreadyMapped.id));
      } else {
        await db.insert(otaRoomRateMappings).values({
          hotelId: connection.hotelId,
          channelConnectionId: connection.id,
          roomCategoryId: category.id,
          ratePlanId: plan.ratePlanId,
          externalRoomTypeId: extRoom.id,
          externalRoomTypeName: extRoom.name,
          externalRatePlanId: extRp.id,
          externalRatePlanName: extRp.name,
          markupPercent: "0.00",
          status: "mapped",
          isActive: true,
        });
      }
      mappedCount += 1;
    }
  }

  // 4. Push live 30-day availability & rates to Channex immediately
  const syncResult = await syncAuthorizedChannel(userId, connection.id, {
    daysAhead: options.daysAhead ?? 30,
    includeRates: true,
  });

  await writeAuditLog({
    userId,
    hotelId: connection.hotelId,
    action: "ota_channel.catalog_pushed",
    entityType: "ota_channel_connection",
    entityId: connection.id,
    metadata: {
      mode: existingExternal.mode,
      createdRoomTypes,
      createdRatePlans,
      mappedCount,
      errorsCount: errors.length,
    },
  });

  return {
    mode: existingExternal.mode,
    categoriesProcessed: categories.length,
    createdRoomTypes,
    createdRatePlans,
    mappedCount,
    errors,
    syncResult,
  };
}

async function generateHotelBookingId(hotelId: string, externalBookingId: string): Promise<string> {
  const [hotelRow] = await db
    .select({ code: hotels.code })
    .from(hotels)
    .where(eq(hotels.id, hotelId))
    .limit(1);

  const prefix = (hotelRow?.code ?? "HTL")
    .split("-")[0]
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase()
    .slice(0, 6) || "HTL";

  const suffix =
    externalBookingId
      .replace(/[^A-Za-z0-9]/g, "")
      .toUpperCase()
      .slice(-6) || String(Date.now()).slice(-6);

  const candidate = `${prefix}-BK-${suffix}`;

  const [collision] = await db
    .select({ id: otaReservations.id })
    .from(otaReservations)
    .where(and(eq(otaReservations.hotelId, hotelId), eq(otaReservations.hotelBookingId, candidate)))
    .limit(1);

  if (!collision) return candidate;
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-BK-${suffix}-${rand}`;
}

/**
 * Processes an inbound Channex booking webhook (new / modified / cancelled) idempotently,
 * allocates a physical room when available, logs conflicts on overbooking, and acknowledges
 * the revision back to Channex.
 */
export async function ingestChannexBookingWebhook(input: {
  event: string;
  propertyId?: string;
  revisionId?: string;
  bookingId?: string;
  payload?: Record<string, unknown>;
}) {
  const rawPayload = input.payload ?? {};
  const revisionId =
    input.revisionId ||
    String(
      rawPayload.booking_revision_id ??
        rawPayload.revision_id ??
        rawPayload.id ??
        input.bookingId ??
        "",
    );
  const propertyId = input.propertyId || String(rawPayload.property_id ?? "");

  if (!propertyId) {
    throw new AppError(400, "MISSING_PROPERTY_ID", "Channex webhook missing property_id.");
  }

  const connection = await findChannelConnectionByChannexPropertyId(propertyId);
  if (!connection) {
    throw new AppError(404, "UNKNOWN_PROPERTY", `No hotel channel connection found for ${propertyId}.`);
  }

  const decryptedKey = decryptOtaSecret(connection.encryptedApiKey);
  let revision: OtaBookingRevisionPayload | null = null;

  if (revisionId) {
    revision = await channexAdapter.fetchBookingRevision({
      revisionId,
      apiKey: decryptedKey,
    });
  }

  if (!revision) {
    revision = parseBookingRevisionData(revisionId || `wh-${Date.now()}`, {
      ...rawPayload,
      property_id: propertyId,
      booking_id: input.bookingId ?? rawPayload.booking_id ?? rawPayload.unique_id,
      status:
        input.event.includes("cancel")
          ? "cancelled"
          : input.event.includes("modif")
            ? "modified"
            : rawPayload.status ?? "new",
    });
  }

  if (!revision.checkInDate || !revision.checkOutDate) {
    throw new AppError(400, "INVALID_BOOKING_DATES", "OTA booking revision missing check-in/check-out dates.");
  }

  // Resolve roomCategoryId via explicit mapping, or auto-map by OTA room type name
  let mappedCategoryId: string | null = null;
  if (revision.externalRoomTypeId) {
    const [mapping] = await db
      .select()
      .from(otaRoomRateMappings)
      .where(
        and(
          eq(otaRoomRateMappings.hotelId, connection.hotelId),
          eq(otaRoomRateMappings.externalRoomTypeId, revision.externalRoomTypeId),
        ),
      )
      .limit(1);
    mappedCategoryId = mapping?.roomCategoryId ?? null;
  }

  if (!mappedCategoryId) {
    const rawRooms = Array.isArray(rawPayload.rooms)
      ? (rawPayload.rooms as Array<Record<string, unknown>>)
      : [];
    const firstRawRoom = rawRooms[0] ?? {};
    const externalRoomName = String(
      firstRawRoom.room_type_name ??
        firstRawRoom.room_name ??
        firstRawRoom.title ??
        rawPayload.room_type_name ??
        rawPayload.room_name ??
        "",
    ).trim();

    if (externalRoomName) {
      const hotelCategories = await db
        .select({ id: roomCategories.id, name: roomCategories.name, code: roomCategories.code })
        .from(roomCategories)
        .where(
          and(
            eq(roomCategories.hotelId, connection.hotelId),
            eq(roomCategories.status, "active"),
          ),
        );
      const matched = matchRoomCategoryByName(externalRoomName, hotelCategories);
      if (matched) {
        mappedCategoryId = matched.category.id;
        // Persist the auto-discovered mapping when externalRoomTypeId is known
        if (revision.externalRoomTypeId) {
          const extRateId = String(
            firstRawRoom.rate_plan_id ?? `auto-${revision.externalRoomTypeId}`,
          );
          const extRateName = String(firstRawRoom.rate_plan_name ?? "Auto-Mapped Rate Plan");
          await db
            .insert(otaRoomRateMappings)
            .values({
              hotelId: connection.hotelId,
              channelConnectionId: connection.id,
              roomCategoryId: matched.category.id,
              ratePlanId: null,
              externalRoomTypeId: revision.externalRoomTypeId,
              externalRoomTypeName: externalRoomName,
              externalRatePlanId: extRateId,
              externalRatePlanName: extRateName,
              markupPercent: "0.00",
              status: "mapped",
              isActive: true,
            })
            .onConflictDoNothing();
        }
      }
    }
  }

  const commissionPercent = Number(connection.commissionPercent);
  const commissionAmount = Math.round(revision.grossAmount * (commissionPercent / 100) * 100) / 100;
  const netAmount = Math.max(0, Math.round((revision.grossAmount - commissionAmount) * 100) / 100);

  const existingResRows = await db
    .select()
    .from(otaReservations)
    .where(
      and(
        eq(otaReservations.hotelId, connection.hotelId),
        eq(otaReservations.provider, "channex"),
        eq(otaReservations.externalBookingId, revision.bookingId),
      ),
    )
    .limit(1);

  const existingReservation = existingResRows[0] ?? null;
  const hotelBookingId =
    existingReservation?.hotelBookingId ??
    (await generateHotelBookingId(connection.hotelId, revision.bookingId));
  const reservationCode = hotelBookingId;
  let allocationId = existingReservation?.allocationId ?? null;
  let overbooked = false;

  if (revision.status === "cancelled") {
    if (allocationId) {
      await db
        .update(roomAllocations)
        .set({ status: "cancelled", updatedAt: new Date() })
        .where(eq(roomAllocations.id, allocationId));
    }
  } else if (!allocationId && mappedCategoryId) {
    // Find an available physical room in the mapped category
    const [categoryRooms, activeBlocks, activeAllocations] = await Promise.all([
      db
        .select({ id: rooms.id, status: rooms.status, isActive: rooms.isActive })
        .from(rooms)
        .where(
          and(
            eq(rooms.hotelId, connection.hotelId),
            eq(rooms.categoryId, mappedCategoryId),
            eq(rooms.isActive, true),
          ),
        ),
      db
        .select({
          roomId: roomBlocks.roomId,
          startDate: roomBlocks.startDate,
          endDate: roomBlocks.endDate,
          status: roomBlocks.status,
        })
        .from(roomBlocks)
        .where(and(eq(roomBlocks.hotelId, connection.hotelId), eq(roomBlocks.status, "active"))),
      db
        .select({
          roomId: roomAllocations.roomId,
          checkInDate: roomAllocations.checkInDate,
          checkOutDate: roomAllocations.checkOutDate,
          status: roomAllocations.status,
        })
        .from(roomAllocations)
        .where(eq(roomAllocations.hotelId, connection.hotelId)),
    ]);

    const today = todayIsoDate();
    const freeRoom = categoryRooms.find(
      (room) =>
        computeRoomAvailabilityState(
          room,
          revision!.checkInDate,
          revision!.checkOutDate,
          activeAllocations,
          activeBlocks,
          today,
        ) === "available",
    );

    if (freeRoom) {
      const [allocation] = await db
        .insert(roomAllocations)
        .values({
          hotelId: connection.hotelId,
          roomId: freeRoom.id,
          categoryId: mappedCategoryId,
          reservationCode,
          guestName: revision.guestName,
          source: "ota",
          channelName: revision.channelName,
          checkInDate: revision.checkInDate,
          checkOutDate: revision.checkOutDate,
          status: "confirmed",
          notes: `Channex Booking ${revision.bookingId} (${revision.paymentCollectionType})`,
        })
        .returning();
      allocationId = allocation.id;
    } else {
      overbooked = true;
    }
  } else if (allocationId && revision.status === "modified") {
    await db
      .update(roomAllocations)
      .set({
        guestName: revision.guestName,
        checkInDate: revision.checkInDate,
        checkOutDate: revision.checkOutDate,
        updatedAt: new Date(),
      })
      .where(eq(roomAllocations.id, allocationId));
  }

  let savedReservation;
  if (existingReservation) {
    const [updated] = await db
      .update(otaReservations)
      .set({
        hotelBookingId,
        externalRevisionId: revision.revisionId,
        allocationId,
        guestName: revision.guestName,
        guestEmail: revision.guestEmail,
        guestPhone: revision.guestPhone,
        roomCategoryId: mappedCategoryId ?? existingReservation.roomCategoryId,
        checkInDate: revision.checkInDate,
        checkOutDate: revision.checkOutDate,
        adults: revision.adults,
        children: revision.children,
        grossAmount: revision.grossAmount.toFixed(2),
        commissionAmount: commissionAmount.toFixed(2),
        netAmount: netAmount.toFixed(2),
        paymentCollectionType: revision.paymentCollectionType,
        bookingStatus: revision.status,
        rawPayload: revision.raw,
        updatedAt: new Date(),
      })
      .where(eq(otaReservations.id, existingReservation.id))
      .returning();
    savedReservation = updated;
  } else {
    const [inserted] = await db
      .insert(otaReservations)
      .values({
        hotelId: connection.hotelId,
        channelConnectionId: connection.id,
        allocationId,
        provider: "channex",
        channelName: revision.channelName,
        externalBookingId: revision.bookingId,
        hotelBookingId,
        externalRevisionId: revision.revisionId,
        guestName: revision.guestName,
        guestEmail: revision.guestEmail,
        guestPhone: revision.guestPhone,
        roomCategoryId: mappedCategoryId,
        checkInDate: revision.checkInDate,
        checkOutDate: revision.checkOutDate,
        adults: revision.adults,
        children: revision.children,
        currency: revision.currency,
        grossAmount: revision.grossAmount.toFixed(2),
        commissionAmount: commissionAmount.toFixed(2),
        netAmount: netAmount.toFixed(2),
        paymentCollectionType: revision.paymentCollectionType,
        bookingStatus: revision.status,
        rawPayload: revision.raw,
        acknowledgedAt: null,
      })
      .returning();
    savedReservation = inserted;
  }

  // Acknowledge to Channex ONLY after the reservation is safely persisted in PostgreSQL
  const ack = revision.revisionId
    ? await channexAdapter.acknowledgeBookingRevision({
        revisionId: revision.revisionId,
        apiKey: decryptedKey,
      })
    : { ok: true, mode: "simulated" as const };

  if (ack.ok) {
    const [acked] = await db
      .update(otaReservations)
      .set({ acknowledgedAt: new Date(), updatedAt: new Date() })
      .where(eq(otaReservations.id, savedReservation.id))
      .returning();
    if (acked) savedReservation = acked;
  }

  if (overbooked) {
    await db.insert(otaSyncLogs).values({
      hotelId: connection.hotelId,
      channelName: revision.channelName,
      triggerEvent: "channex_webhook_overbooking_conflict",
      status: "conflict",
      affectedCategoryId: mappedCategoryId,
      centralAvailableCount: 0,
      otaReportedCount: 1,
      conflictDetails: `Overbooking conflict for OTA booking ${revision.bookingId} (${revision.checkInDate} to ${revision.checkOutDate}): no physical room available.`,
      conflictStatus: "open",
      payload: { externalBookingId: revision.bookingId, revisionId: revision.revisionId },
    });
  } else {
    await triggerOtaAvailabilityRecalculation({
      hotelId: connection.hotelId,
      channelName: revision.channelName,
      triggerEvent: `channex_webhook_${revision.status}`,
      affectedCategoryId: mappedCategoryId,
    });
  }

  invalidateOtaLiveHoldsCache(connection.hotelId);

  return {
    reservation: savedReservation,
    allocationId,
    overbooked,
    acknowledged: ack.ok,
  };
}

// ============================================================================
// OTA Reservations — Listing, Feed Pull, Room Assignment & Retry Sync
// ============================================================================

export type OtaReservationSyncState =
  | "synced"
  | "pending_mapping"
  | "modified"
  | "cancelled"
  | "error";

export type OtaReservationDTO = {
  id: string;
  hotelId: string;
  hotelName: string;
  channelConnectionId: string | null;
  allocationId: string | null;
  reservationCode: string | null;
  roomId: string | null;
  roomNumber: string | null;
  roomCategoryId: string | null;
  roomCategoryName: string | null;
  provider: string;
  channelName: string;
  externalBookingId: string;
  hotelBookingId: string | null;
  externalRevisionId: string;
  guestName: string;
  guestEmail: string | null;
  guestPhone: string | null;
  checkInDate: string;
  checkOutDate: string;
  adults: number;
  children: number;
  currency: string;
  grossAmount: number;
  commissionAmount: number;
  netAmount: number;
  paymentCollectionType: "ota_prepaid" | "pay_at_hotel";
  bookingStatus: "new" | "modified" | "cancelled";
  allocationStatus: string | null;
  syncState: OtaReservationSyncState;
  conflictMessage: string | null;
  acknowledgedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type OtaReservationsOverview = {
  reservations: OtaReservationDTO[];
  summary: {
    total: number;
    syncedConfirmed: number;
    pendingMapping: number;
    syncExceptions: number;
  };
  channels: string[];
};

export async function listAuthorizedOtaReservations(
  userId: string,
  filters: {
    hotelId?: string;
    channel?: string;
    syncState?: string;
    search?: string;
  } = {},
): Promise<OtaReservationsOverview> {
  const { hotelIds } = await resolveAuthorizedHotelIds(userId, filters.hotelId);
  if (hotelIds.length === 0) {
    return {
      reservations: [],
      summary: { total: 0, syncedConfirmed: 0, pendingMapping: 0, syncExceptions: 0 },
      channels: [],
    };
  }

  const [rows, openConflicts] = await Promise.all([
    db
      .select({
        id: otaReservations.id,
        hotelId: otaReservations.hotelId,
        hotelName: hotels.name,
        channelConnectionId: otaReservations.channelConnectionId,
        allocationId: otaReservations.allocationId,
        reservationCode: roomAllocations.reservationCode,
        allocationStatus: roomAllocations.status,
        roomId: roomAllocations.roomId,
        roomNumber: rooms.roomNumber,
        roomCategoryId: otaReservations.roomCategoryId,
        roomCategoryName: roomCategories.name,
        provider: otaReservations.provider,
        channelName: otaReservations.channelName,
        externalBookingId: otaReservations.externalBookingId,
        hotelBookingId: otaReservations.hotelBookingId,
        externalRevisionId: otaReservations.externalRevisionId,
        guestName: otaReservations.guestName,
        guestEmail: otaReservations.guestEmail,
        guestPhone: otaReservations.guestPhone,
        checkInDate: otaReservations.checkInDate,
        checkOutDate: otaReservations.checkOutDate,
        adults: otaReservations.adults,
        children: otaReservations.children,
        currency: otaReservations.currency,
        grossAmount: otaReservations.grossAmount,
        commissionAmount: otaReservations.commissionAmount,
        netAmount: otaReservations.netAmount,
        paymentCollectionType: otaReservations.paymentCollectionType,
        bookingStatus: otaReservations.bookingStatus,
        acknowledgedAt: otaReservations.acknowledgedAt,
        createdAt: otaReservations.createdAt,
        updatedAt: otaReservations.updatedAt,
      })
      .from(otaReservations)
      .innerJoin(hotels, eq(otaReservations.hotelId, hotels.id))
      .leftJoin(roomCategories, eq(otaReservations.roomCategoryId, roomCategories.id))
      .leftJoin(roomAllocations, eq(otaReservations.allocationId, roomAllocations.id))
      .leftJoin(rooms, eq(roomAllocations.roomId, rooms.id))
      .where(inArray(otaReservations.hotelId, hotelIds))
      .orderBy(desc(otaReservations.createdAt))
      .limit(200),
    db
      .select({
        conflictDetails: otaSyncLogs.conflictDetails,
        payload: otaSyncLogs.payload,
      })
      .from(otaSyncLogs)
      .where(and(inArray(otaSyncLogs.hotelId, hotelIds), eq(otaSyncLogs.conflictStatus, "open"))),
  ]);

  const conflictByBookingId = new Map<string, string>();
  for (const conflict of openConflicts) {
    const extId =
      conflict.payload && typeof conflict.payload.externalBookingId === "string"
        ? conflict.payload.externalBookingId
        : null;
    if (extId && conflict.conflictDetails) {
      conflictByBookingId.set(extId, conflict.conflictDetails);
    }
  }

  const allDtos: OtaReservationDTO[] = rows.map((row) => {
    const conflictMessage = conflictByBookingId.get(row.externalBookingId) ?? null;
    let syncState: OtaReservationSyncState;
    if (row.bookingStatus === "cancelled") {
      syncState = "cancelled";
    } else if (conflictMessage || !row.acknowledgedAt) {
      syncState = "error";
    } else if (!row.allocationId) {
      syncState = "pending_mapping";
    } else if (row.bookingStatus === "modified") {
      syncState = "modified";
    } else {
      syncState = "synced";
    }

    return {
      id: row.id,
      hotelId: row.hotelId,
      hotelName: row.hotelName,
      channelConnectionId: row.channelConnectionId,
      allocationId: row.allocationId,
      reservationCode: row.reservationCode ?? null,
      roomId: row.roomId ?? null,
      roomNumber: row.roomNumber ?? null,
      roomCategoryId: row.roomCategoryId ?? null,
      roomCategoryName: row.roomCategoryName ?? null,
      provider: row.provider,
      channelName: row.channelName,
      externalBookingId: row.externalBookingId,
      hotelBookingId: row.hotelBookingId ?? row.reservationCode ?? null,
      externalRevisionId: row.externalRevisionId,
      guestName: row.guestName,
      guestEmail: row.guestEmail ?? null,
      guestPhone: row.guestPhone ?? null,
      checkInDate: row.checkInDate,
      checkOutDate: row.checkOutDate,
      adults: row.adults,
      children: row.children,
      currency: row.currency,
      grossAmount: Number(row.grossAmount),
      commissionAmount: Number(row.commissionAmount),
      netAmount: Number(row.netAmount),
      paymentCollectionType: row.paymentCollectionType,
      bookingStatus: row.bookingStatus,
      allocationStatus: row.allocationStatus ?? null,
      syncState,
      conflictMessage,
      acknowledgedAt: row.acknowledgedAt ? row.acknowledgedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  });

  const channels = [...new Set(allDtos.map((r) => r.channelName))].sort();

  const summary = {
    total: allDtos.length,
    syncedConfirmed: allDtos.filter(
      (r) => r.syncState === "synced" || r.syncState === "modified",
    ).length,
    pendingMapping: allDtos.filter((r) => r.syncState === "pending_mapping").length,
    syncExceptions: allDtos.filter((r) => r.syncState === "error").length,
  };

  let filtered = allDtos;
  if (filters.channel && filters.channel !== "all") {
    const ch = filters.channel.toLowerCase();
    filtered = filtered.filter((r) => r.channelName.toLowerCase() === ch);
  }
  if (filters.syncState && filters.syncState !== "all") {
    filtered = filtered.filter((r) => r.syncState === filters.syncState);
  }
  if (filters.search && filters.search.trim()) {
    const q = filters.search.trim().toLowerCase();
    filtered = filtered.filter(
      (r) =>
        r.externalBookingId.toLowerCase().includes(q) ||
        (r.hotelBookingId && r.hotelBookingId.toLowerCase().includes(q)) ||
        (r.reservationCode && r.reservationCode.toLowerCase().includes(q)) ||
        r.guestName.toLowerCase().includes(q) ||
        r.channelName.toLowerCase().includes(q),
    );
  }

  return { reservations: filtered, summary, channels };
}

export async function pullAuthorizedOtaBookings(userId: string, hotelId?: string) {
  const { access, hotelIds } = await resolveAuthorizedHotelIds(userId, hotelId);
  if (hotelIds.length === 0) {
    return { mode: "simulated" as const, fetched: 0, ingested: 0, errors: [] as string[] };
  }

  for (const hId of hotelIds) {
    assertHotelOtaWrite(access, hId, "update");
  }

  const connections = await listChannelConnectionsByHotelIds(hotelIds);
  const activeConnections = connections.filter(
    (c) => c.isSyncEnabled && normalizeChannelStatus(c.status) !== "disabled",
  );

  if (activeConnections.length === 0) {
    return { mode: "simulated" as const, fetched: 0, ingested: 0, errors: [] as string[] };
  }

  // Group allowed property IDs by unique Channex API key so multi-hotel / multi-key setups pull all feeds
  const keyToPropertyIds = new Map<string, Set<string>>();
  for (const conn of activeConnections) {
    const key = decryptOtaSecret(conn.encryptedApiKey) ?? "";
    const propSet = keyToPropertyIds.get(key) ?? new Set<string>();
    if (conn.channexPropertyId) propSet.add(conn.channexPropertyId);
    if (conn.externalPropertyId) propSet.add(conn.externalPropertyId);
    keyToPropertyIds.set(key, propSet);
  }

  let mode: "live" | "simulated" = "simulated";
  let fetched = 0;
  let ingested = 0;
  const errors: string[] = [];
  const seenRevisionIds = new Set<string>();

  for (const [apiKey, allowedPropertyIds] of keyToPropertyIds.entries()) {
    const feed = await channexAdapter.fetchBookingRevisionsFeed({
      apiKey: apiKey || null,
    });
    if (feed.mode === "live") mode = "live";
    fetched += feed.revisions.length;

    for (const rev of feed.revisions) {
      if (!allowedPropertyIds.has(rev.propertyId)) continue;
      if (seenRevisionIds.has(rev.revisionId)) continue;
      seenRevisionIds.add(rev.revisionId);
      try {
        await ingestChannexBookingWebhook({
          event: `booking_${rev.status}`,
          propertyId: rev.propertyId,
          revisionId: rev.revisionId,
          bookingId: rev.bookingId,
          payload: rev.raw,
        });
        ingested += 1;
      } catch (error) {
        errors.push(
          `Booking ${rev.bookingId}: ${error instanceof Error ? error.message : "Ingestion failed"}`,
        );
      }
    }
  }

  return {
    mode,
    fetched,
    ingested,
    errors,
  };
}

export async function assignRoomToOtaReservation(
  userId: string,
  reservationId: string,
  input: { roomId: string; notes?: string | null },
) {
  const [reservation] = await db
    .select()
    .from(otaReservations)
    .where(eq(otaReservations.id, reservationId))
    .limit(1);

  if (!reservation) {
    throw new AppError(404, "NOT_FOUND", "OTA reservation not found.");
  }

  const access = await requireActiveAccess(userId);
  assertHotelOtaWrite(access, reservation.hotelId, "update");

  if (reservation.bookingStatus === "cancelled") {
    throw new AppError(400, "BOOKING_CANCELLED", "Cannot assign a room to a cancelled OTA booking.");
  }

  const hotelBookingId =
    reservation.hotelBookingId ??
    (await generateHotelBookingId(reservation.hotelId, reservation.externalBookingId));

  const { room, allocationId, updated } = await db.transaction(async (tx) => {
    const locked = await lockRoomRow(input.roomId, tx);
    if (!locked || locked.hotel_id !== reservation.hotelId || !locked.is_active) {
      throw new AppError(404, "ROOM_NOT_FOUND", "Selected active room not found in this hotel.");
    }

    const roomRecord = {
      id: locked.id,
      roomNumber: locked.room_number,
      categoryId: locked.category_id,
      status: locked.status as "available" | "reserved" | "occupied" | "cleaning" | "maintenance",
      isActive: locked.is_active,
    };

    const [activeBlocks, activeAllocations] = await Promise.all([
      tx
        .select({
          roomId: roomBlocks.roomId,
          startDate: roomBlocks.startDate,
          endDate: roomBlocks.endDate,
          status: roomBlocks.status,
        })
        .from(roomBlocks)
        .where(and(eq(roomBlocks.hotelId, reservation.hotelId), eq(roomBlocks.status, "active"))),
      tx
        .select({
          id: roomAllocations.id,
          roomId: roomAllocations.roomId,
          checkInDate: roomAllocations.checkInDate,
          checkOutDate: roomAllocations.checkOutDate,
          status: roomAllocations.status,
        })
        .from(roomAllocations)
        .where(eq(roomAllocations.hotelId, reservation.hotelId)),
    ]);

    const otherAllocations = activeAllocations.filter((a) => a.id !== reservation.allocationId);
    const state = computeRoomAvailabilityState(
      roomRecord,
      reservation.checkInDate,
      reservation.checkOutDate,
      otherAllocations,
      activeBlocks,
      todayIsoDate(),
    );

    if (state !== "available") {
      throw new AppError(
        409,
        "ROOM_UNAVAILABLE",
        `Room ${roomRecord.roomNumber} is currently ${state} for ${reservation.checkInDate} to ${reservation.checkOutDate}.`,
      );
    }

    // Protect target category's OTHER unassigned OTA reservations (e.g. during cross-category upgrades)
    await assertCategoryCapacityForNewBooking(tx, {
      hotelId: reservation.hotelId,
      categoryId: roomRecord.categoryId,
      checkInDate: reservation.checkInDate,
      checkOutDate: reservation.checkOutDate,
      excludeAllocationId: reservation.allocationId,
      excludeOtaReservationId: reservation.id,
    });

    let nextAllocationId = reservation.allocationId;
    if (nextAllocationId) {
      await tx
        .update(roomAllocations)
        .set({
          roomId: roomRecord.id,
          categoryId: roomRecord.categoryId,
          notes: input.notes ?? undefined,
          updatedAt: new Date(),
        })
        .where(eq(roomAllocations.id, nextAllocationId));
    } else {
      const [inserted] = await tx
        .insert(roomAllocations)
        .values({
          hotelId: reservation.hotelId,
          roomId: roomRecord.id,
          categoryId: roomRecord.categoryId,
          reservationCode: hotelBookingId,
          guestName: reservation.guestName,
          source: "ota",
          channelName: reservation.channelName,
          checkInDate: reservation.checkInDate,
          checkOutDate: reservation.checkOutDate,
          status: "confirmed",
          notes: input.notes ?? `Assigned from OTA booking ${reservation.externalBookingId}`,
          createdBy: userId,
        })
        .returning();
      nextAllocationId = inserted.id;
    }

    const [updatedReservation] = await tx
      .update(otaReservations)
      .set({
        hotelBookingId,
        allocationId: nextAllocationId,
        roomCategoryId: roomRecord.categoryId,
        updatedAt: new Date(),
      })
      .where(eq(otaReservations.id, reservation.id))
      .returning();

    return { room: roomRecord, allocationId: nextAllocationId, updated: updatedReservation };
  });

  // Resolve any open conflict logs for this booking
  const openConflicts = await db
    .select({ id: otaSyncLogs.id, payload: otaSyncLogs.payload })
    .from(otaSyncLogs)
    .where(
      and(
        eq(otaSyncLogs.hotelId, reservation.hotelId),
        eq(otaSyncLogs.conflictStatus, "open"),
      ),
    );
  for (const log of openConflicts) {
    if (log.payload?.externalBookingId === reservation.externalBookingId) {
      await db
        .update(otaSyncLogs)
        .set({ conflictStatus: "resolved", resolvedBy: userId, resolvedAt: new Date() })
        .where(eq(otaSyncLogs.id, log.id));
    }
  }

  await writeAuditLog({
    userId,
    hotelId: reservation.hotelId,
    action: "ota_reservation.room_assigned",
    entityType: "ota_reservation",
    entityId: reservation.id,
    metadata: {
      externalBookingId: reservation.externalBookingId,
      roomId: room.id,
      roomNumber: room.roomNumber,
      allocationId,
    },
  });

  invalidateOtaLiveHoldsCache(reservation.hotelId);

  await triggerOtaAvailabilityRecalculation({
    hotelId: reservation.hotelId,
    channelName: reservation.channelName,
    triggerEvent: "ota_reservation_room_assigned",
    affectedCategoryId: room.categoryId,
    affectedRoomId: room.id,
    triggeredBy: userId,
  });

  return { reservation: updated, allocationId, roomNumber: room.roomNumber };
}

export async function retryOtaReservationSync(userId: string, reservationId: string) {
  const [reservation] = await db
    .select()
    .from(otaReservations)
    .where(eq(otaReservations.id, reservationId))
    .limit(1);

  if (!reservation) {
    throw new AppError(404, "NOT_FOUND", "OTA reservation not found.");
  }

  const access = await requireActiveAccess(userId);
  assertHotelOtaWrite(access, reservation.hotelId, "update");

  const connection = reservation.channelConnectionId
    ? await findChannelConnectionById(reservation.channelConnectionId)
    : null;

  const propertyId = connection?.channexPropertyId ?? connection?.externalPropertyId;
  if (!propertyId) {
    throw new AppError(
      400,
      "MISSING_CHANNEL_CONNECTION",
      "This reservation is not linked to an active Channex channel connection.",
    );
  }

  const result = await ingestChannexBookingWebhook({
    event: `booking_${reservation.bookingStatus}`,
    propertyId,
    revisionId: reservation.externalRevisionId,
    bookingId: reservation.externalBookingId,
    payload: reservation.rawPayload,
  });

  await writeAuditLog({
    userId,
    hotelId: reservation.hotelId,
    action: "ota_reservation.sync_retried",
    entityType: "ota_reservation",
    entityId: reservation.id,
    metadata: {
      externalBookingId: reservation.externalBookingId,
      allocationId: result.allocationId,
      overbooked: result.overbooked,
      acknowledged: result.acknowledged,
    },
  });

  return result;
}

/**
 * Automatically maps external Channex room types and rate plans to local hotel
 * room categories and active rate plans using fuzzy name/code/meal-plan matching,
 * then pushes availability & rates for newly mapped connections.
 */
export async function autoMapAuthorizedConnections(
  userId: string,
  input: { hotelId?: string; connectionId?: string } = {},
) {
  const { access, hotelIds } = await resolveAuthorizedHotelIds(userId, input.hotelId);
  for (const hId of hotelIds) {
    assertHotelOtaWrite(access, hId, "update");
  }

  let targetConnections = await listChannelConnectionsByHotelIds(hotelIds);
  if (input.connectionId) {
    targetConnections = targetConnections.filter((c) => c.id === input.connectionId);
  }
  targetConnections = targetConnections.filter(
    (c) => normalizeChannelStatus(c.status) !== "disabled",
  );

  let mappedCreated = 0;
  let alreadyMapped = 0;
  let unmatchedCount = 0;
  const unmatchedNames: string[] = [];
  const syncedConnectionIds: string[] = [];

  for (const conn of targetConnections) {
    const decryptedKey = decryptOtaSecret(conn.encryptedApiKey);
    const propertyId = conn.channexPropertyId || conn.externalPropertyId;
    const { listings } = await channexAdapter.fetchExternalListings({
      propertyId,
      apiKey: decryptedKey,
    });

    const [categories, activeRatePlans, existingMappings] = await Promise.all([
      db
        .select({ id: roomCategories.id, name: roomCategories.name, code: roomCategories.code })
        .from(roomCategories)
        .where(and(eq(roomCategories.hotelId, conn.hotelId), eq(roomCategories.status, "active"))),
      db
        .select({
          id: roomRatePlans.id,
          roomCategoryId: roomRatePlans.roomCategoryId,
          planName: roomRatePlans.planName,
          defaultMealPlan: roomRatePlans.defaultMealPlan,
        })
        .from(roomRatePlans)
        .where(and(eq(roomRatePlans.hotelId, conn.hotelId), eq(roomRatePlans.status, "active"))),
      db
        .select()
        .from(otaRoomRateMappings)
        .where(eq(otaRoomRateMappings.channelConnectionId, conn.id)),
    ]);

    const existingKeys = new Set(
      existingMappings.map((m) => `${m.roomCategoryId}:${m.externalRatePlanId}`),
    );
    let createdForConn = 0;

    for (const listing of listings) {
      const catMatch = matchRoomCategoryByName(listing.externalRoomTypeName, categories);
      if (!catMatch) {
        unmatchedCount += 1;
        unmatchedNames.push(listing.externalRoomTypeName);
        continue;
      }

      const key = `${catMatch.category.id}:${listing.externalRatePlanId}`;
      if (existingKeys.has(key)) {
        alreadyMapped += 1;
        continue;
      }

      const matchedPlan = matchRatePlanForCategory(
        catMatch.category.id,
        listing.externalRatePlanName,
        activeRatePlans,
      );

      await db
        .insert(otaRoomRateMappings)
        .values({
          hotelId: conn.hotelId,
          channelConnectionId: conn.id,
          roomCategoryId: catMatch.category.id,
          ratePlanId: matchedPlan?.id ?? null,
          externalRoomTypeId: listing.externalRoomTypeId,
          externalRoomTypeName: listing.externalRoomTypeName,
          externalRatePlanId: listing.externalRatePlanId,
          externalRatePlanName: listing.externalRatePlanName,
          markupPercent: "0.00",
          status: "mapped",
          isActive: true,
        })
        .onConflictDoNothing();

      existingKeys.add(key);
      mappedCreated += 1;
      createdForConn += 1;
    }

    if (createdForConn > 0) {
      await writeAuditLog({
        userId,
        hotelId: conn.hotelId,
        action: "ota_mapping.auto_mapped",
        entityType: "ota_channel_connection",
        entityId: conn.id,
        metadata: {
          channelName: conn.channelName,
          createdForConn,
        },
      });

      if (conn.isSyncEnabled) {
        try {
          await executeChannelSync(conn, {
            daysAhead: 30,
            includeRates: true,
            triggeredBy: userId,
            triggerEvent: "auto_map_initial_sync",
          });
          syncedConnectionIds.push(conn.id);
        } catch {
          // Non-fatal; mapping was still saved
        }
      }
    }
  }

  return {
    connectionsProcessed: targetConnections.length,
    mappedCreated,
    alreadyMapped,
    unmatchedCount,
    unmatchedNames: [...new Set(unmatchedNames)],
    syncedConnections: syncedConnectionIds.length,
  };
}

/**
 * Pushes targeted availability, an optional OTA cap, or a Stop-Sell (availability=0
 * + stop_sell=true) for a specific room category and date range to all enabled
 * Channex connections for the hotel.
 */
export async function pushCategoryAvailabilityControl(
  userId: string,
  input: {
    hotelId: string;
    roomCategoryId: string;
    startDate: string;
    endDate: string;
    stopSell: boolean;
    otaCap?: number | null;
  },
) {
  const access = await requireActiveAccess(userId);
  assertHotelOtaWrite(access, input.hotelId, "update");

  const connections = (await listChannelConnectionsByHotelIds([input.hotelId])).filter(
    (c) => c.isSyncEnabled && normalizeChannelStatus(c.status) !== "disabled",
  );

  if (connections.length === 0) {
    throw new AppError(
      400,
      "NO_ACTIVE_CHANNELS",
      "No active OTA channel connections are enabled for this hotel.",
    );
  }

  const [categoryRooms, activeBlocks, activeAllocations, unassignedOtaReservations, allMappings] =
    await Promise.all([
      db
        .select({
          id: rooms.id,
          categoryId: rooms.categoryId,
          status: rooms.status,
          isActive: rooms.isActive,
        })
        .from(rooms)
        .where(and(eq(rooms.hotelId, input.hotelId), eq(rooms.categoryId, input.roomCategoryId))),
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
          checkInDate: otaReservations.checkInDate,
          checkOutDate: otaReservations.checkOutDate,
        })
        .from(otaReservations)
        .where(
          and(
            eq(otaReservations.hotelId, input.hotelId),
            eq(otaReservations.roomCategoryId, input.roomCategoryId),
            isNull(otaReservations.allocationId),
            ne(otaReservations.bookingStatus, "cancelled"),
          ),
        ),
      db
        .select()
        .from(otaRoomRateMappings)
        .where(
          and(
            eq(otaRoomRateMappings.hotelId, input.hotelId),
            eq(otaRoomRateMappings.roomCategoryId, input.roomCategoryId),
            eq(otaRoomRateMappings.isActive, true),
          ),
        ),
    ]);

  const today = todayIsoDate();
  const dates: string[] = [];
  let cursor = input.startDate;
  let guard = 0;
  while (cursor <= input.endDate && guard < 90) {
    dates.push(cursor);
    cursor = addDaysIso(cursor, 1);
    guard += 1;
  }

  const dailyCentral = dates.map((date) => {
    const nextDate = addDaysIso(date, 1);
    let avail = 0;
    for (const room of categoryRooms) {
      if (
        computeRoomAvailabilityState(
          room,
          date,
          nextDate,
          activeAllocations,
          activeBlocks,
          today,
        ) === "available"
      ) {
        avail += 1;
      }
    }
    const unassignedOtaHolds = unassignedOtaReservations.filter((res) =>
      staysOverlap(res.checkInDate, res.checkOutDate, date, nextDate),
    ).length;
    return { date, centralAvailable: Math.max(0, avail - unassignedOtaHolds) };
  });

  let pushedChannels = 0;
  let mode: "live" | "simulated" = "simulated";
  const now = new Date();

  for (const conn of connections) {
    const connMappings = allMappings.filter((m) => m.channelConnectionId === conn.id);
    if (connMappings.length === 0) continue;

    const decryptedKey = decryptOtaSecret(conn.encryptedApiKey);
    const propertyId = conn.channexPropertyId || conn.externalPropertyId;

    const availUpdates: AvailabilityUpdateItem[] = [];
    const restrictionUpdates: RateRestrictionUpdateItem[] = [];
    const seenRoomTypes = new Set<string>();

    for (const mapping of connMappings) {
      if (!seenRoomTypes.has(mapping.externalRoomTypeId)) {
        seenRoomTypes.add(mapping.externalRoomTypeId);
        for (const day of dailyCentral) {
          const effectiveAvail = input.stopSell
            ? 0
            : input.otaCap !== null && input.otaCap !== undefined
              ? Math.min(day.centralAvailable, input.otaCap)
              : day.centralAvailable;
          availUpdates.push({
            propertyId,
            roomTypeId: mapping.externalRoomTypeId,
            dateFrom: day.date,
            dateTo: day.date,
            availability: effectiveAvail,
          });
        }
      }

      if (mapping.externalRatePlanId) {
        restrictionUpdates.push({
          propertyId,
          ratePlanId: mapping.externalRatePlanId,
          dateFrom: input.startDate,
          dateTo: input.endDate,
          stopSell: input.stopSell,
        });
      }
    }

    const availResult = await channexAdapter.pushAvailability({
      updates: availUpdates,
      apiKey: decryptedKey,
    });
    mode = availResult.mode;

    // Push stop_sell restriction flag for BOTH Stop-Sell (true) and Re-Open (false) without touching rates
    if (restrictionUpdates.length > 0) {
      await channexAdapter
        .pushRates({
          updates: restrictionUpdates,
          apiKey: decryptedKey,
        })
        .catch(() => undefined);
    }

    const firstDayAvail = dailyCentral[0]?.centralAvailable ?? 0;
    const pushedFirstDay = input.stopSell
      ? 0
      : input.otaCap !== null && input.otaCap !== undefined
        ? Math.min(firstDayAvail, input.otaCap)
        : firstDayAvail;

    await db
      .update(otaChannelConnections)
      .set({
        lastSyncedAt: now,
        status: availResult.ok ? "connected" : "sync_warning",
        statusMessage: availResult.ok ? null : availResult.message,
        updatedAt: now,
      })
      .where(eq(otaChannelConnections.id, conn.id));

    await db.insert(otaSyncLogs).values({
      hotelId: input.hotelId,
      channelName: conn.channelName,
      triggerEvent: input.stopSell
        ? "availability_stop_sell_push"
        : input.otaCap !== null && input.otaCap !== undefined
          ? "availability_ota_cap_push"
          : "availability_manual_push",
      status: availResult.ok ? "success" : "failed",
      affectedCategoryId: input.roomCategoryId,
      centralAvailableCount: firstDayAvail,
      otaReportedCount: pushedFirstDay,
      conflictDetails: availResult.ok ? null : availResult.message,
      triggeredBy: userId,
      payload: {
        provider: conn.provider,
        mode: availResult.mode,
        startDate: input.startDate,
        endDate: input.endDate,
        stopSell: input.stopSell,
        otaCap: input.otaCap ?? null,
        updatesCount: availUpdates.length,
      },
    });

    pushedChannels += 1;
  }

  await writeAuditLog({
    userId,
    hotelId: input.hotelId,
    action: input.stopSell ? "ota_availability.stop_sell" : "ota_availability.pushed",
    entityType: "room_category",
    entityId: input.roomCategoryId,
    metadata: {
      startDate: input.startDate,
      endDate: input.endDate,
      stopSell: input.stopSell,
      otaCap: input.otaCap ?? null,
      pushedChannels,
    },
  });

  return {
    pushedChannels,
    mode,
    startDate: input.startDate,
    endDate: input.endDate,
    stopSell: input.stopSell,
    otaCap: input.otaCap ?? null,
  };
}
