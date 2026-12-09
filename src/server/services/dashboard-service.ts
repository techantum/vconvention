import { count, inArray } from "drizzle-orm";
import type { DashboardSnapshot } from "@/lib/dashboard/dashboard-metrics";
import { db } from "@/lib/db/client";
import { roomInspectionsVerifications } from "@/lib/db/domain-schema";
import { hasPermission, hotelIdsForPermission } from "@/lib/permissions/access";
import { addDaysIso, todayIsoDate } from "@/lib/rooms/rules";
import { AppError } from "@/lib/utils/api";
import { loadAccessContext } from "@/server/services/access-service";
import { listAuthorizedHotels } from "@/server/services/hotel-service";
import { listAuthorizedChannelConnections } from "@/server/services/ota-channel-service";
import { listReservationsWorkspace } from "@/server/services/reservation-service";
import {
  getRoomAvailabilityData,
  getRoomInventoryDashboardData,
} from "@/server/services/room-service";

export async function getDashboardSnapshot(userId: string): Promise<DashboardSnapshot> {
  const access = await loadAccessContext(userId);
  if (!access || access.accountStatus !== "active") {
    throw new AppError(403, "FORBIDDEN", "An active account is required to view the dashboard.");
  }

  const hotels = await listAuthorizedHotels(userId, "active");
  const hotelIds = hotels.map((hotel) => hotel.id);
  const availabilityHotelIds = hotelIds.filter((hotelId) =>
    hasPermission(access, "room_availability.view", hotelId),
  );
  const roomHotelIds = hotelIds.filter(
    (hotelId) =>
      hasPermission(access, "rooms.view", hotelId) ||
      hasPermission(access, "room_availability.view", hotelId),
  );
  const today = todayIsoDate();
  const tomorrow = addDaysIso(today, 1);
  const inspectionScope = hotelIdsForPermission(access, "room_operations_audits.view");
  const inspectionHotelIds =
    inspectionScope === "all"
      ? hotelIds
      : hotelIds.filter((hotelId) => inspectionScope.includes(hotelId));
  const paymentHotelIds = hotelIds.filter((hotelId) =>
    hasPermission(access, "payments_gst_invoices.view", hotelId),
  );
  const otaHotelIds = hotelIds.filter(
    (hotelId) =>
      hasPermission(access, "channel_connections.view", hotelId) ||
      hasPermission(access, "ota_sync.view", hotelId),
  );

  const [reservationData, roomData, channelDataByHotel, inspections] = await Promise.all([
    listReservationsWorkspace(userId, {
      hotelId: "all",
      source: "all",
      status: "all",
    }),
    availabilityHotelIds.length
      ? getRoomAvailabilityData(userId, { startDate: today, endDate: tomorrow }).then((res) => ({
          rooms: res.rooms.map((room) => ({
            id: room.id,
            hotelId: room.hotelId,
            roomNumber: room.roomNumber,
            categoryName: room.categoryName,
            status: room.availabilityState,
            isActive: room.isActive,
          })),
        }))
      : roomHotelIds.length
        ? getRoomInventoryDashboardData(userId, {})
        : Promise.resolve({
            rooms: [] as Array<{
              id: string;
              hotelId: string;
              roomNumber: string;
              categoryName: string;
              status: string;
              isActive: boolean;
            }>,
          }),
    Promise.all(otaHotelIds.map((hotelId) => listAuthorizedChannelConnections(userId, hotelId))),
    inspectionHotelIds.length
      ? db
          .select({
            hotelId: roomInspectionsVerifications.hotelId,
            overallStatus: roomInspectionsVerifications.overallStatus,
            count: count(),
          })
          .from(roomInspectionsVerifications)
          .where(inArray(roomInspectionsVerifications.hotelId, inspectionHotelIds))
          .groupBy(roomInspectionsVerifications.hotelId, roomInspectionsVerifications.overallStatus)
      : Promise.resolve([]),
  ]);

  const activeHotelIds = new Set(hotelIds);
  const authorizedRoomHotelIds = new Set(roomHotelIds);

  return {
    generatedAt: new Date().toISOString(),
    hotels: hotels.map(({ id, name, code }) => ({ id, name, code })),
    rooms: roomData.rooms
      .filter(
        (room) => activeHotelIds.has(room.hotelId) && authorizedRoomHotelIds.has(room.hotelId),
      )
      .map((room) => ({
        hotelId: room.hotelId,
        roomId: room.id,
        roomNumber: room.roomNumber,
        categoryName: room.categoryName,
        status: room.status,
        isActive: room.isActive,
      })),
    reservations: reservationData.reservations
      .filter((reservation) => activeHotelIds.has(reservation.hotelId))
      .map((reservation) => ({
        id: reservation.id,
        walkInId: reservation.walkInId,
        bookingCode: reservation.bookingCode,
        guestName: reservation.guestName,
        hotelId: reservation.hotelId,
        hotelName: reservation.hotelName,
        roomId: reservation.roomId,
        roomNumber: reservation.roomNumber,
        categoryName: reservation.categoryName,
        sourceLabel: reservation.sourceLabel,
        checkInDate: reservation.checkInDate,
        checkOutDate: reservation.checkOutDate,
        createdAt: reservation.createdAt,
        advanceAmount: reservation.advanceAmount,
        paymentMode: reservation.paymentMode,
        paymentLabel: reservation.paymentLabel,
        status: reservation.status,
        statusLabel: reservation.statusLabel,
        statusFilterKey: reservation.statusFilterKey,
        isPendingPayment: reservation.isPendingPayment,
      })),
    paymentHotelIds,
    channels: channelDataByHotel
      .flatMap(({ connections }) => connections)
      .filter((channel) => activeHotelIds.has(channel.hotelId))
      .map((channel) => ({
        id: channel.id,
        hotelId: channel.hotelId,
        channelName: channel.channelName,
        status: channel.status,
        isSyncEnabled: channel.isSyncEnabled,
        lastSyncedAt: channel.lastSyncedAt,
        mappedCategoriesCount: channel.mappedCategoriesCount,
        totalCategoriesCount: channel.totalCategoriesCount,
      })),
    inspections: inspections.map((inspection) => ({
      hotelId: inspection.hotelId,
      overallStatus: inspection.overallStatus,
      count: Number(inspection.count),
    })),
  };
}
