import { and, eq, isNull, ne } from "drizzle-orm";
import { Suspense } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requirePageSession } from "@/lib/auth/session";
import { DEFAULT_BRANDING_THEME } from "@/lib/branding/theme";
import { db } from "@/lib/db/client";
import {
  otaReservations,
  roomAllocations,
  roomBlocks,
  roomRatePlans,
  rooms,
} from "@/lib/db/domain-schema";
import {
  addDaysIso,
  computeRoomAvailabilityState,
  staysOverlap,
  todayIsoDate,
} from "@/lib/rooms/rules";
import { getServerRouteState } from "@/lib/navigation/server-route-state";
import { expireStaleRoomBlocks } from "@/server/repositories/room-repository";
import { getBrandingForTheme } from "@/server/services/branding-service";
import { listAuthorizedHotels } from "@/server/services/hotel-service";
import {
  listAuthorizedChannelConnections,
  listAuthorizedRoomRateMappings,
} from "@/server/services/ota-channel-service";
import { listAuthorizedRoomCategories } from "@/server/services/room-category-service";
import { RoomRateMappingClient } from "./room-rate-mapping-client";

function initialsFor(name: string | null | undefined) {
  const parts = (name ?? "SA").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

async function RoomRateMappingContent({
  searchParams,
}: {
  searchParams: Promise<{ channelConnectionId?: string; hotelId?: string }>;
}) {
  const [params, routeState, session] = await Promise.all([
    searchParams,
    getServerRouteState<{ channelConnectionId?: string; hotelId?: string }>(
      "room-rate-mapping-list",
    ),
    requirePageSession(),
  ]);
  const initialConnectionId = params.channelConnectionId ?? routeState.channelConnectionId;
  const requestedHotelId = params.hotelId ?? routeState.hotelId;

  const [branding, hotels, allOverview] = await Promise.all([
    getBrandingForTheme().catch(() => DEFAULT_BRANDING_THEME),
    listAuthorizedHotels(session.user.id),
    listAuthorizedChannelConnections(session.user.id).catch(() => ({
      connections: [],
      summary: {
        activeCount: 0,
        totalCount: 0,
        syncSuccessRate: 100,
        updatesToday: 0,
        lastGlobalSyncAt: null,
        alertsCount: 0,
        firstAlertMessage: null,
      },
    })),
  ]);

  const requestedConn = initialConnectionId
    ? allOverview.connections.find((c) => c.id === initialConnectionId)
    : undefined;
  const validRequestedHotel = requestedHotelId
    ? hotels.find((h) => h.id === requestedHotelId)?.id
    : undefined;

  const defaultHotelId =
    requestedConn?.hotelId ??
    validRequestedHotel ??
    allOverview.connections[0]?.hotelId ??
    hotels[0]?.id ??
    "";

  const today = todayIsoDate();
  const tomorrow = addDaysIso(today, 1);

  if (defaultHotelId) {
    await expireStaleRoomBlocks(today, [defaultHotelId]).catch(() => undefined);
  }

  const [
    mappings,
    categories,
    hotelRooms,
    activeBlocks,
    activeAllocations,
    unassignedOtaReservations,
    ratePlans,
  ] = defaultHotelId
    ? await Promise.all([
        listAuthorizedRoomRateMappings(session.user.id, defaultHotelId).catch(() => []),
        listAuthorizedRoomCategories(session.user.id, { hotelId: defaultHotelId }).catch(() => []),
        db
          .select({
            id: rooms.id,
            categoryId: rooms.categoryId,
            status: rooms.status,
            isActive: rooms.isActive,
          })
          .from(rooms)
          .where(eq(rooms.hotelId, defaultHotelId))
          .catch(() => []),
        db
          .select({
            roomId: roomBlocks.roomId,
            startDate: roomBlocks.startDate,
            endDate: roomBlocks.endDate,
            status: roomBlocks.status,
          })
          .from(roomBlocks)
          .where(and(eq(roomBlocks.hotelId, defaultHotelId), eq(roomBlocks.status, "active")))
          .catch(() => []),
        db
          .select({
            roomId: roomAllocations.roomId,
            checkInDate: roomAllocations.checkInDate,
            checkOutDate: roomAllocations.checkOutDate,
            status: roomAllocations.status,
          })
          .from(roomAllocations)
          .where(eq(roomAllocations.hotelId, defaultHotelId))
          .catch(() => []),
        db
          .select({
            roomCategoryId: otaReservations.roomCategoryId,
            checkInDate: otaReservations.checkInDate,
            checkOutDate: otaReservations.checkOutDate,
          })
          .from(otaReservations)
          .where(
            and(
              eq(otaReservations.hotelId, defaultHotelId),
              isNull(otaReservations.allocationId),
              ne(otaReservations.bookingStatus, "cancelled"),
            ),
          )
          .catch(() => []),
        db
          .select({
            id: roomRatePlans.id,
            roomCategoryId: roomRatePlans.roomCategoryId,
            name: roomRatePlans.planName,
            weekdayRate: roomRatePlans.weekdayRate,
            weekendRate: roomRatePlans.weekendRate,
          })
          .from(roomRatePlans)
          .where(and(eq(roomRatePlans.hotelId, defaultHotelId), eq(roomRatePlans.status, "active")))
          .catch(() => []),
      ])
    : [[], [], [], [], [], [], []];

  const availabilityByCategory = new Map<string, { available: number; total: number }>();
  for (const room of hotelRooms) {
    if (!room.isActive) continue;
    const entry = availabilityByCategory.get(room.categoryId) ?? { available: 0, total: 0 };
    entry.total += 1;
    if (
      computeRoomAvailabilityState(
        room,
        today,
        tomorrow,
        activeAllocations,
        activeBlocks,
        today,
      ) === "available"
    ) {
      entry.available += 1;
    }
    availabilityByCategory.set(room.categoryId, entry);
  }

  for (const [catId, entry] of availabilityByCategory.entries()) {
    const unassignedHoldsToday = unassignedOtaReservations.filter(
      (res) =>
        res.roomCategoryId === catId &&
        staysOverlap(res.checkInDate, res.checkOutDate, today, tomorrow),
    ).length;
    entry.available = Math.max(0, entry.available - unassignedHoldsToday);
  }

  const hotelConnections = allOverview.connections.filter((c) => c.hotelId === defaultHotelId);

  return (
    <DashboardShell
      branding={branding}
      activeGroupId="channel-partners"
      activeHref="/dashboard/room-rate-mapping"
      userInitials={initialsFor(session.user.name)}
    >
      <RoomRateMappingClient
        key={defaultHotelId}
        hotels={hotels.map((h) => ({ id: h.id, name: h.name, code: h.code }))}
        hotelId={defaultHotelId}
        connections={hotelConnections}
        initialSelectedConnectionId={requestedConn?.id ?? hotelConnections[0]?.id ?? "all"}
        initialMappings={mappings.map((m) => ({
          ...m,
          markupPercent: Number(m.markupPercent),
        }))}
        categories={categories.map((c) => {
          const stats = availabilityByCategory.get(c.id) ?? { available: 0, total: 0 };
          return {
            id: c.id,
            name: c.name,
            code: c.code,
            baseRate: Number(c.baseRate),
            availableToday: stats.available,
            totalRooms: stats.total,
          };
        })}
        ratePlans={ratePlans.map((rp) => ({
          id: rp.id,
          roomCategoryId: rp.roomCategoryId,
          name: rp.name,
          weekdayRate: Number(rp.weekdayRate),
          weekendRate: Number(rp.weekendRate),
        }))}
      />
    </DashboardShell>
  );
}

export default function RoomRateMappingPage({
  searchParams,
}: {
  searchParams: Promise<{ channelConnectionId?: string; hotelId?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <p className="p-6 text-sm text-on-surface-muted">Loading room &amp; rate mappings...</p>
      }
    >
      <RoomRateMappingContent searchParams={searchParams} />
    </Suspense>
  );
}
