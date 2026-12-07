import { and, eq } from "drizzle-orm";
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
import type {
  AvailabilityUpdateItem,
  OtaBookingRevisionPayload,
  RateRestrictionUpdateItem,
} from "@/lib/ota/types";
import { hasPermission, hotelIdsForPermission } from "@/lib/permissions/access";
import { addDaysIso, computeRoomAvailabilityState, todayIsoDate } from "@/lib/rooms/rules";
import { AppError } from "@/lib/utils/api";
import { channexAdapter, parseBookingRevisionData } from "@/server/integrations/channex/client";
import {
  countActiveRoomCategoriesByHotel,
  findChannelConnectionByChannexPropertyId,
  findChannelConnectionById,
  findRoomRateMappingById,
  getOtaSyncStatsForHotels,
  listChannelConnectionsByHotelIds,
  listOtaReservationsByHotelIds,
  listRoomRateMappingsByHotelIds,
} from "@/server/repositories/ota-repository";
import { loadAccessContext } from "@/server/services/access-service";
import { writeAuditLog } from "@/server/services/audit-service";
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

  // Prefer the linked plan if active on this date, else any active plan covering this date
  const effectivePlan =
    (linkedPlan && linkedPlan.effectiveFrom <= date && linkedPlan.effectiveUntil >= date
      ? linkedPlan
      : undefined) ??
    categoryPlans.find((rp) => rp.effectiveFrom <= date && rp.effectiveUntil >= date) ??
    linkedPlan ??
    categoryPlans[0];

  if (effectivePlan) {
    const weekend = Number(effectivePlan.weekendRate);
    const weekday = Number(effectivePlan.weekdayRate);
    // Push ONLY weekday and weekend rates to OTA (never corporateRate)
    return isWeekend && weekend > 0 ? weekend : weekday;
  }

  return categoryBaseRate;
}

/**
 * Computes date-by-date availability and rates for all active mappings of a channel
 * connection and pushes them to Channex (live or simulated).
 */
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

  const daysAhead = options.daysAhead ?? 30;
  const includeRates = options.includeRates ?? true;
  const startDate = todayIsoDate();
  const decryptedKey = decryptOtaSecret(connection.encryptedApiKey);
  const targetPropertyId = connection.channexPropertyId || connection.externalPropertyId;

  const [mappings, hotelRooms, activeBlocks, activeAllocations, ratePlans, categories] =
    await Promise.all([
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

    const category = categoryById.get(mapping.roomCategoryId);
    const ratePlan = mapping.ratePlanId ? ratePlanById.get(mapping.ratePlanId) : undefined;
    const categoryPlans = ratePlans.filter((rp) => rp.roomCategoryId === mapping.roomCategoryId);
    const markupMultiplier = 1 + Number(mapping.markupPercent) / 100;

    for (let offset = 0; offset < daysAhead; offset += 1) {
      const date = addDaysIso(startDate, offset);
      const nextDate = addDaysIso(date, 1);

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

      if (offset === 0) totalTodayAvailable += availableCount;

      availabilityUpdates.push({
        propertyId: targetPropertyId,
        roomTypeId: mapping.externalRoomTypeId,
        dateFrom: date,
        dateTo: date,
        availability: availableCount,
      });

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
      triggerEvent: `channex_${availResult.mode}_ari_push`,
      status: allOk ? "success" : "failed",
      centralAvailableCount: totalTodayAvailable,
      otaReportedCount: totalTodayAvailable,
      conflictDetails: allOk ? null : statusMessage,
      conflictStatus: allOk ? null : "open",
      triggeredBy: userId,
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
    userId,
    hotelId: connection.hotelId,
    action: allOk ? "ota_channel.sync_success" : "ota_channel.sync_failed",
    entityType: "ota_channel_connection",
    entityId: connection.id,
    metadata: {
      channelName: connection.channelName,
      mode: availResult.mode,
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
      externalRoomTypeId: created.externalRoomTypeId,
    },
  });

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

  for (const listing of existingExternal.listings) {
    if (existingExternal.mode === "simulated" || verifiedRoomTypeById.has(listing.externalRoomTypeId)) {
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

      // 3. Upsert mapping in ota_room_rate_mappings (replacing any stale unverified mapping for this category)
      const alreadyMapped = existingMappings.find(
        (m) =>
          m.roomCategoryId === category.id &&
          (m.externalRatePlanId === extRp!.id || !verifiedRoomTypeById.has(m.externalRoomTypeId)),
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

export async function listAuthorizedOtaReservations(userId: string, hotelId?: string) {
  const { hotelIds } = await resolveAuthorizedHotelIds(userId, hotelId);
  return listOtaReservationsByHotelIds(hotelIds);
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

  // Resolve roomCategoryId via mapping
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

  const commissionPercent = Number(connection.commissionPercent);
  const commissionAmount = Math.round(revision.grossAmount * (commissionPercent / 100) * 100) / 100;
  const netAmount = Math.max(0, Math.round((revision.grossAmount - commissionAmount) * 100) / 100);
  const reservationCode = `OTA-${connection.channelCode}-${revision.bookingId.slice(-8).toUpperCase()}`;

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

  const ack = revision.revisionId
    ? await channexAdapter.acknowledgeBookingRevision({
        revisionId: revision.revisionId,
        apiKey: decryptedKey,
      })
    : { ok: true, mode: "simulated" as const };

  let savedReservation;
  if (existingReservation) {
    const [updated] = await db
      .update(otaReservations)
      .set({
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
        acknowledgedAt: ack.ok ? new Date() : existingReservation.acknowledgedAt,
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
        acknowledgedAt: ack.ok ? new Date() : null,
      })
      .returning();
    savedReservation = inserted;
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

  return {
    reservation: savedReservation,
    allocationId,
    overbooked,
    acknowledged: ack.ok,
  };
}
