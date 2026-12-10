import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { user } from "@/lib/db/auth-schema";
import {
  paymentTransactions,
  roomCategories,
  roomInspectionsVerifications,
  rooms,
} from "@/lib/db/domain-schema";
import { hasPermission } from "@/lib/permissions/access";
import { addDaysIso, todayIsoDate } from "@/lib/rooms/rules";
import { loadAccessContext } from "@/server/services/access-service";
import { getGstInvoiceSettings } from "@/server/services/gst-settings-service";
import { listAuthorizedHotels } from "@/server/services/hotel-service";
import { listAuthorizedChannelConnections } from "@/server/services/ota-channel-service";
import { listReservationsWorkspace } from "@/server/services/reservation-service";
import {
  getRoomAvailabilityData,
  getRoomInventoryDashboardData,
} from "@/server/services/room-service";

export type ReportResource =
  | "reservation_reports"
  | "occupancy_reports"
  | "revenue_reports"
  | "payment_reports"
  | "gst_reports"
  | "ota_reports"
  | "inspection_reports";

export type ReportHotel = {
  id: string;
  name: string;
  code: string;
};

export type ReportRoom = {
  id: string;
  hotelId: string;
  roomNumber: string;
  floor: string;
  categoryId: string;
  categoryName: string;
  nightlyRate: number;
  status: string;
  isActive: boolean;
  serviceManagerName: string;
};

export type ReportReservation = {
  id: string;
  walkInId: string | null;
  bookingCode: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  hotelId: string;
  hotelName: string;
  roomId: string;
  roomNumber: string;
  categoryId: string;
  categoryName: string;
  sourceKey: string;
  sourceLabel: string;
  checkInDate: string;
  checkOutDate: string;
  createdAt: string;
  totalPayable: number;
  advanceAmount: number;
  dueAmount: number;
  paymentMode: string;
  paymentLabel: string;
  status: "confirmed" | "checked_in" | "checked_out" | "cancelled";
  statusLabel: string;
  isPendingPayment: boolean;
};

export type ReportPayment = {
  id: string;
  hotelId: string;
  hotelName: string;
  bookingCode: string;
  guestName: string;
  amount: number;
  refundedAmount: number;
  method: string;
  flow: string;
  status: string;
  referenceNumber: string;
  receivedByName: string;
  createdAt: string;
};

export type ReportChannel = {
  id: string;
  hotelId: string;
  channelName: string;
  status: string;
  isSyncEnabled: boolean;
  lastSyncedAt: string | null;
  mappedCategoriesCount: number;
  totalCategoriesCount: number;
};

export type ReportInspection = {
  id: string;
  hotelId: string;
  roomId: string;
  roomNumber: string;
  floor: string;
  categoryName: string;
  serviceManagerName: string;
  overallStatus: string;
  exceptionApproved: boolean;
  turnaroundMinutes: number;
  createdAt: string;
  updatedAt: string;
};

export type ReportsSnapshot = {
  authorized: boolean;
  resource: ReportResource;
  generatedAt: string;
  hotels: ReportHotel[];
  rooms: ReportRoom[];
  reservations: ReportReservation[];
  payments: ReportPayment[];
  channels: ReportChannel[];
  inspections: ReportInspection[];
  gstSettings: {
    termsAndConditions: string;
    defaultFooter: string;
  };
};

function emptySnapshot(resource: ReportResource, authorized: boolean): ReportsSnapshot {
  return {
    authorized,
    resource,
    generatedAt: new Date().toISOString(),
    hotels: [],
    rooms: [],
    reservations: [],
    payments: [],
    channels: [],
    inspections: [],
    gstSettings: {
      termsAndConditions: "",
      defaultFooter: "",
    },
  };
}

export async function getReportsSnapshot(
  userId: string,
  resource: ReportResource,
): Promise<ReportsSnapshot> {
  const access = await loadAccessContext(userId);
  if (!access || access.accountStatus !== "active") {
    return emptySnapshot(resource, false);
  }

  const allHotels = await listAuthorizedHotels(userId, "active");
  const permittedHotels = allHotels.filter((hotel) =>
    hasPermission(access, `${resource}.view`, hotel.id),
  );

  if (permittedHotels.length === 0) {
    return emptySnapshot(resource, false);
  }

  const hotelIds = permittedHotels.map((hotel) => hotel.id);
  const hotelIdSet = new Set(hotelIds);
  const hotelNameById = new Map(permittedHotels.map((hotel) => [hotel.id, hotel.name]));

  const today = todayIsoDate();
  const tomorrow = addDaysIso(today, 1);

  const needsReservations =
    resource === "reservation_reports" ||
    resource === "occupancy_reports" ||
    resource === "revenue_reports" ||
    resource === "payment_reports" ||
    resource === "gst_reports" ||
    resource === "ota_reports";

  const needsRooms =
    resource === "occupancy_reports" ||
    resource === "revenue_reports" ||
    resource === "reservation_reports" ||
    resource === "inspection_reports";

  const needsPayments =
    resource === "payment_reports" ||
    resource === "revenue_reports" ||
    resource === "gst_reports";

  const needsChannels = resource === "ota_reports";
  const needsInspections = resource === "inspection_reports";
  const needsGst = resource === "gst_reports" || resource === "payment_reports";

  const [
    reservationWorkspace,
    roomAvailability,
    roomInventory,
    dbRooms,
    persistedPayments,
    channelLists,
    inspectionRows,
    gstSettings,
  ] = await Promise.all([
    needsReservations
      ? listReservationsWorkspace(userId, {
          hotelId: "all",
          source: "all",
          status: "all",
        }).catch(() => ({ reservations: [] }))
      : Promise.resolve({ reservations: [] }),
    needsRooms
      ? getRoomAvailabilityData(userId, { startDate: today, endDate: tomorrow }).catch(() => null)
      : Promise.resolve(null),
    needsRooms && !hasPermission(access, "room_availability.view", hotelIds[0])
      ? getRoomInventoryDashboardData(userId, {}).catch(() => null)
      : Promise.resolve(null),
    needsRooms
      ? db
          .select({
            id: rooms.id,
            hotelId: rooms.hotelId,
            roomNumber: rooms.roomNumber,
            floor: rooms.floor,
            categoryId: rooms.categoryId,
            categoryName: roomCategories.name,
            baseRate: roomCategories.baseRate,
            status: rooms.status,
            isActive: rooms.isActive,
            serviceManagerName: user.name,
          })
          .from(rooms)
          .innerJoin(roomCategories, eq(rooms.categoryId, roomCategories.id))
          .leftJoin(user, eq(rooms.serviceManagerId, user.id))
          .where(inArray(rooms.hotelId, hotelIds))
      : Promise.resolve([]),
    needsPayments
      ? db
          .select({
            id: paymentTransactions.id,
            hotelId: paymentTransactions.hotelId,
            bookingCode: paymentTransactions.bookingCode,
            guestName: paymentTransactions.guestName,
            amount: paymentTransactions.amount,
            refundedAmount: paymentTransactions.refundedAmount,
            method: paymentTransactions.method,
            flow: paymentTransactions.flow,
            status: paymentTransactions.status,
            providerReference: paymentTransactions.providerReference,
            retrievalReferenceNumber: paymentTransactions.retrievalReferenceNumber,
            providerPaymentId: paymentTransactions.providerPaymentId,
            receivedBy: paymentTransactions.receivedBy,
            createdAt: paymentTransactions.createdAt,
          })
          .from(paymentTransactions)
          .where(inArray(paymentTransactions.hotelId, hotelIds))
          .orderBy(desc(paymentTransactions.createdAt))
          .limit(500)
          .catch(() => [])
      : Promise.resolve([]),
    needsChannels
      ? Promise.all(
          hotelIds.map((hotelId) =>
            listAuthorizedChannelConnections(userId, hotelId).catch(() => ({
              hotelId,
              hotelName: "",
              connections: [],
            })),
          ),
        )
      : Promise.resolve([]),
    needsInspections
      ? db
          .select({
            id: roomInspectionsVerifications.id,
            hotelId: roomInspectionsVerifications.hotelId,
            roomId: roomInspectionsVerifications.roomId,
            roomNumber: roomInspectionsVerifications.roomNumber,
            categoryName: roomInspectionsVerifications.categoryName,
            inspectedByName: roomInspectionsVerifications.inspectedByName,
            overallStatus: roomInspectionsVerifications.overallStatus,
            exceptionApproved: roomInspectionsVerifications.exceptionApproved,
            createdAt: roomInspectionsVerifications.createdAt,
            updatedAt: roomInspectionsVerifications.updatedAt,
          })
          .from(roomInspectionsVerifications)
          .where(inArray(roomInspectionsVerifications.hotelId, hotelIds))
      : Promise.resolve([]),
    needsGst
      ? getGstInvoiceSettings().catch(() => ({
          termsAndConditions: "",
          defaultFooter: "",
        }))
      : Promise.resolve({ termsAndConditions: "", defaultFooter: "" }),
  ]);

  const liveStatusByRoomId = new Map<string, string>();
  if (roomAvailability?.rooms) {
    for (const r of roomAvailability.rooms) {
      liveStatusByRoomId.set(r.id, r.availabilityState);
    }
  } else if (roomInventory?.rooms) {
    for (const r of roomInventory.rooms) {
      liveStatusByRoomId.set(r.id, r.status);
    }
  }

  const mappedRooms: ReportRoom[] = dbRooms
    .filter((r) => hotelIdSet.has(r.hotelId))
    .map((r) => ({
      id: r.id,
      hotelId: r.hotelId,
      roomNumber: r.roomNumber,
      floor: r.floor || "Ground Floor",
      categoryId: r.categoryId,
      categoryName: r.categoryName,
      nightlyRate: Number(r.baseRate) || 0,
      status: liveStatusByRoomId.get(r.id) ?? r.status,
      isActive: r.isActive,
      serviceManagerName: r.serviceManagerName?.trim() || "Unassigned",
    }));

  const roomById = new Map(mappedRooms.map((r) => [r.id, r]));

  const reservations: ReportReservation[] = reservationWorkspace.reservations
    .filter((r) => hotelIdSet.has(r.hotelId))
    .map((r) => ({
      id: r.id,
      walkInId: r.walkInId,
      bookingCode: r.bookingCode,
      guestName: r.guestName,
      guestPhone: r.guestPhone,
      guestEmail: r.guestEmail,
      hotelId: r.hotelId,
      hotelName: r.hotelName,
      roomId: r.roomId,
      roomNumber: r.roomNumber,
      categoryId: r.categoryId,
      categoryName: r.categoryName,
      sourceKey: r.sourceKey,
      sourceLabel: r.sourceLabel,
      checkInDate: r.checkInDate,
      checkOutDate: r.checkOutDate,
      createdAt: r.createdAt,
      totalPayable: Number(r.totalPayable) || 0,
      advanceAmount: Number(r.advanceAmount) || 0,
      dueAmount: Number(r.dueAmount) || 0,
      paymentMode: r.paymentMode,
      paymentLabel: r.paymentLabel,
      status: r.status,
      statusLabel: r.statusLabel,
      isPendingPayment: r.isPendingPayment,
    }));

  const payments: ReportPayment[] = persistedPayments
    .filter((p) => hotelIdSet.has(p.hotelId))
    .map((p) => ({
      id: p.id,
      hotelId: p.hotelId,
      hotelName: hotelNameById.get(p.hotelId) ?? "Hotel",
      bookingCode: p.bookingCode ?? "—",
      guestName: p.guestName ?? "Guest",
      amount: Number(p.amount) || 0,
      refundedAmount: Number(p.refundedAmount) || 0,
      method: p.method,
      flow: p.flow,
      status: p.status,
      referenceNumber:
        p.providerReference ?? p.retrievalReferenceNumber ?? p.providerPaymentId ?? "—",
      receivedByName: p.receivedBy ?? "Front Desk",
      createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : String(p.createdAt),
    }));

  const channels: ReportChannel[] = channelLists
    .flatMap((entry) => entry.connections)
    .map((c) => ({
      id: c.id,
      hotelId: c.hotelId,
      channelName: c.channelName,
      status: c.status,
      isSyncEnabled: c.isSyncEnabled,
      lastSyncedAt: c.lastSyncedAt,
      mappedCategoriesCount: c.mappedCategoriesCount,
      totalCategoriesCount: c.totalCategoriesCount,
    }));

  const inspections: ReportInspection[] = inspectionRows.map((row) => {
    const room = roomById.get(row.roomId);
    const createdMs = row.createdAt.getTime();
    const updatedMs = row.updatedAt.getTime();
    const diffMins = Math.max(15, Math.round((updatedMs - createdMs) / 60000));
    return {
      id: row.id,
      hotelId: row.hotelId,
      roomId: row.roomId,
      roomNumber: row.roomNumber,
      floor: room?.floor ?? "Ground Floor",
      categoryName: row.categoryName ?? room?.categoryName ?? "General",
      serviceManagerName:
        row.inspectedByName?.trim() || room?.serviceManagerName || "Front Desk",
      overallStatus: row.overallStatus,
      exceptionApproved: row.exceptionApproved,
      turnaroundMinutes: diffMins,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  });

  return {
    authorized: true,
    resource,
    generatedAt: new Date().toISOString(),
    hotels: permittedHotels.map(({ id, name, code }) => ({ id, name, code })),
    rooms: mappedRooms,
    reservations,
    payments,
    channels,
    inspections,
    gstSettings: {
      termsAndConditions: gstSettings.termsAndConditions,
      defaultFooter: gstSettings.defaultFooter,
    },
  };
}
