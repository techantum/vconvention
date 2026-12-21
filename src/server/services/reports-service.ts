import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { user } from "@/lib/db/auth-schema";
import {
  invoices,
  otaReservations,
  paymentTransactions,
  roomCategories,
  roomInspectionVerificationItems,
  roomInspectionsVerifications,
  rooms,
  type InvoiceLineItemRecord,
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
  allocationId: string | null;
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
  roomTariff: number;
  gstAmount: number;
  roomChargesTotal: number;
  miscChargesTotal: number;
  miscGstTotal: number;
  totalPayable: number;
  advanceAmount: number;
  dueAmount: number;
  paymentMode: string;
  paymentCategory: "online" | "offline";
  gstApplicable: boolean;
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
  paymentCategory: "online" | "offline";
  gstApplicable: boolean;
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
  turnaroundMinutes: number | null;
  verifiedItems: number;
  damagedItems: number;
  missingItems: number;
  totalItems: number;
  createdAt: string;
  updatedAt: string;
};

export type ReportInvoice = {
  id: string;
  hotelId: string;
  walkInId: string | null;
  invoiceNumber: string;
  bookingCode: string;
  status: string;
  invoiceDate: string;
  hotelName: string;
  hotelAddress: string;
  hotelPhone: string;
  hotelEmail: string;
  hotelGstin: string;
  sacCode: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  guestAddress: string;
  guestGstin: string;
  guestIdProof: string;
  roomSummary: string;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  paymentMethod: string;
  paymentCollectionType: string;
  roomCharges: number;
  extensionCharges: number;
  miscCharges: number;
  discountAmount: number;
  subtotal: number;
  gstRate: number;
  cgstAmount: number;
  sgstAmount: number;
  gstAmount: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  lineItems: InvoiceLineItemRecord[];
  footerText: string;
  termsAndConditions: string;
  createdAt: string;
};

export type ReportOtaReservation = {
  id: string;
  hotelId: string;
  allocationId: string | null;
  bookingCode: string;
  channelName: string;
  guestName: string;
  roomSummary: string;
  checkInDate: string;
  checkOutDate: string;
  grossAmount: number;
  commissionAmount: number;
  netAmount: number;
  status: string;
  createdAt: string;
};

export type ReportsSnapshot = {
  authorized: boolean;
  resource: ReportResource;
  generatedAt: string;
  hotels: ReportHotel[];
  rooms: ReportRoom[];
  reservations: ReportReservation[];
  payments: ReportPayment[];
  invoices: ReportInvoice[];
  otaReservations: ReportOtaReservation[];
  channels: ReportChannel[];
  inspections: ReportInspection[];
  gstSettings: {
    accommodationHsnCode: string;
    gstTaxPercentage: number;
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
    invoices: [],
    otaReservations: [],
    channels: [],
    inspections: [],
    gstSettings: {
      accommodationHsnCode: "996311",
      gstTaxPercentage: 12,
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
  const needsInvoices = resource === "gst_reports";
  const needsGst = resource === "gst_reports" || resource === "payment_reports";

  const [
    reservationWorkspace,
    roomAvailability,
    roomInventory,
    dbRooms,
    persistedPayments,
    persistedInvoices,
    persistedOtaReservations,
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
            walkInId: paymentTransactions.walkInId,
            bookingCode: paymentTransactions.bookingCode,
            guestName: paymentTransactions.guestName,
            amount: paymentTransactions.amount,
            refundedAmount: paymentTransactions.refundedAmount,
            method: paymentTransactions.method,
            paymentCategory: paymentTransactions.paymentCategory,
            gstApplicable: paymentTransactions.gstApplicable,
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
          .catch(() => [])
      : Promise.resolve([]),
    needsInvoices
      ? db
          .select()
          .from(invoices)
          .where(inArray(invoices.hotelId, hotelIds))
          .orderBy(desc(invoices.createdAt))
          .catch(() => [])
      : Promise.resolve([]),
    needsChannels
      ? db
          .select({
            id: otaReservations.id,
            hotelId: otaReservations.hotelId,
            allocationId: otaReservations.allocationId,
            externalBookingId: otaReservations.externalBookingId,
            hotelBookingId: otaReservations.hotelBookingId,
            channelName: otaReservations.channelName,
            guestName: otaReservations.guestName,
            categoryName: roomCategories.name,
            checkInDate: otaReservations.checkInDate,
            checkOutDate: otaReservations.checkOutDate,
            grossAmount: otaReservations.grossAmount,
            commissionAmount: otaReservations.commissionAmount,
            netAmount: otaReservations.netAmount,
            bookingStatus: otaReservations.bookingStatus,
            createdAt: otaReservations.createdAt,
          })
          .from(otaReservations)
          .leftJoin(roomCategories, eq(otaReservations.roomCategoryId, roomCategories.id))
          .where(inArray(otaReservations.hotelId, hotelIds))
          .orderBy(desc(otaReservations.createdAt))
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
          accommodationHsnCode: "996311",
          gstTaxPercentage: 12,
          termsAndConditions: "",
          defaultFooter: "",
        }))
      : Promise.resolve({
          accommodationHsnCode: "996311",
          gstTaxPercentage: 12,
          termsAndConditions: "",
          defaultFooter: "",
        }),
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
      allocationId: r.allocationId,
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
      roomTariff: Number(r.roomTariff) || 0,
      gstAmount: Number(r.gstAmount) || 0,
      roomChargesTotal: Number(r.roomChargesTotal) || 0,
      miscChargesTotal: Number(r.miscChargesTotal) || 0,
      miscGstTotal: Number(r.miscGstTotal) || 0,
      totalPayable: Number(r.totalPayable) || 0,
      advanceAmount: Number(r.advanceAmount) || 0,
      dueAmount: Number(r.dueAmount) || 0,
      paymentMode: r.paymentMode,
      paymentCategory: r.paymentCategory === "offline" ? "offline" : "online",
      gstApplicable: r.gstApplicable ?? true,
      paymentLabel: r.paymentLabel,
      status: r.status,
      statusLabel: r.statusLabel,
      isPendingPayment: r.isPendingPayment,
    }));

  const persistedWalkInIds = new Set(
    persistedPayments
      .map((p) => p.walkInId)
      .filter((id): id is string => Boolean(id)),
  );
  const persistedBookingCodes = new Set(
    persistedPayments
      .map((p) => p.bookingCode?.trim().toLowerCase())
      .filter((code): code is string => Boolean(code)),
  );

  const payments: ReportPayment[] = [
    ...persistedPayments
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
        paymentCategory: (p.paymentCategory === "offline" ? "offline" : "online") as "online" | "offline",
        gstApplicable: Boolean(p.gstApplicable),
        flow: p.flow,
        status: p.status,
        referenceNumber:
          p.providerReference ?? p.retrievalReferenceNumber ?? p.providerPaymentId ?? "—",
        receivedByName: p.receivedBy ?? "Front Desk",
        createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : String(p.createdAt),
      })),
    ...reservations
      .filter((r) => {
        if (r.status === "cancelled" || r.advanceAmount <= 0) return false;
        const isWalkInAdvance =
          Boolean(r.walkInId) &&
          !persistedWalkInIds.has(r.walkInId!) &&
          r.paymentMode !== "later";
        const isOtaAdvance =
          !r.walkInId &&
          r.sourceKey !== "walk-in" &&
          r.sourceKey !== "walk_in" &&
          r.sourceKey !== "direct" &&
          !persistedBookingCodes.has(r.bookingCode.trim().toLowerCase());
        return isWalkInAdvance || isOtaAdvance;
      })
      .map((r) => {
        const isOta =
          !r.walkInId &&
          r.sourceKey !== "walk-in" &&
          r.sourceKey !== "walk_in" &&
          r.sourceKey !== "direct";
        return {
          id: `TXN-${r.bookingCode}`,
          hotelId: r.hotelId,
          hotelName: r.hotelName,
          bookingCode: r.bookingCode,
          guestName: r.guestName,
          amount: r.advanceAmount,
          refundedAmount: 0,
          method: isOta ? "ota" : r.paymentMode,
          paymentCategory: (r.paymentCategory === "offline" ? "offline" : "online") as "online" | "offline",
          gstApplicable: r.gstApplicable ?? true,
          flow: isOta ? "ota" : "counter",
          status: r.dueAmount > 0 ? "partial" : "captured",
          referenceNumber: r.bookingCode,
          receivedByName: isOta ? r.sourceLabel : "Front Desk",
          createdAt: r.createdAt,
        };
      }),
  ];

  const reportInvoices: ReportInvoice[] = persistedInvoices
    .filter((inv) => hotelIdSet.has(inv.hotelId) && inv.status !== "void")
    .map((inv) => ({
      id: inv.id,
      hotelId: inv.hotelId,
      walkInId: inv.walkInId,
      invoiceNumber: inv.invoiceNumber,
      bookingCode: inv.bookingCode,
      status: inv.status,
      invoiceDate: inv.invoiceDate,
      hotelName: inv.hotelName,
      hotelAddress: inv.hotelAddress,
      hotelPhone: inv.hotelPhone,
      hotelEmail: inv.hotelEmail,
      hotelGstin: inv.hotelGstin,
      sacCode: inv.sacCode || "996311",
      guestName: inv.guestName,
      guestPhone: inv.guestPhone,
      guestEmail: inv.guestEmail,
      guestAddress: inv.guestAddress,
      guestGstin: inv.guestGstin,
      guestIdProof: inv.guestIdProof,
      roomSummary: inv.roomSummary,
      checkInDate: inv.checkInDate,
      checkOutDate: inv.checkOutDate,
      nights: inv.nights,
      paymentMethod: inv.paymentMethod,
      paymentCollectionType: inv.paymentCollectionType,
      roomCharges: Number(inv.roomCharges) || 0,
      extensionCharges: Number(inv.extensionCharges) || 0,
      miscCharges: Number(inv.miscCharges) || 0,
      discountAmount: Number(inv.discountAmount) || 0,
      subtotal: Number(inv.subtotal) || 0,
      gstRate: Number(inv.gstRate) || 0,
      cgstAmount: Number(inv.cgstAmount) || 0,
      sgstAmount: Number(inv.sgstAmount) || 0,
      gstAmount: Number(inv.gstAmount) || 0,
      totalAmount: Number(inv.totalAmount) || 0,
      paidAmount: Number(inv.paidAmount) || 0,
      balanceDue: Number(inv.balanceDue) || 0,
      lineItems: Array.isArray(inv.lineItems) ? inv.lineItems : [],
      footerText: inv.footerText,
      termsAndConditions: inv.termsAndConditions,
      createdAt: inv.createdAt instanceof Date ? inv.createdAt.toISOString() : String(inv.createdAt),
    }));

  const reportOtaReservations: ReportOtaReservation[] = persistedOtaReservations
    .filter((row) => hotelIdSet.has(row.hotelId))
    .map((row) => {
      const gross = Number(row.grossAmount) || 0;
      const commission = Number(row.commissionAmount) || 0;
      const rawNet = Number(row.netAmount) || 0;
      const net =
        rawNet > 0 ? rawNet : Math.max(0, gross - commission);
      return {
        id: row.id,
        hotelId: row.hotelId,
        allocationId: row.allocationId,
        bookingCode: row.hotelBookingId || row.externalBookingId,
        channelName: row.channelName,
        guestName: row.guestName,
        roomSummary: row.categoryName ? `Unassigned · ${row.categoryName}` : "Unassigned",
        checkInDate: String(row.checkInDate).slice(0, 10),
        checkOutDate: String(row.checkOutDate).slice(0, 10),
        grossAmount: gross,
        commissionAmount: commission,
        netAmount: net,
        status: row.bookingStatus,
        createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
      };
    });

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

  const inspectionIds = inspectionRows.map((row) => row.id);
  const inspectionItemRows =
    needsInspections && inspectionIds.length > 0
      ? await db
          .select({
            verificationId: roomInspectionVerificationItems.verificationId,
            conditionStatus: roomInspectionVerificationItems.conditionStatus,
          })
          .from(roomInspectionVerificationItems)
          .where(inArray(roomInspectionVerificationItems.verificationId, inspectionIds))
          .catch(() => [])
      : [];

  const itemStatsByInspection = new Map<
    string,
    { verified: number; damaged: number; missing: number; total: number }
  >();
  for (const item of inspectionItemRows) {
    const cur = itemStatsByInspection.get(item.verificationId) ?? {
      verified: 0,
      damaged: 0,
      missing: 0,
      total: 0,
    };
    cur.total += 1;
    if (item.conditionStatus === "Verified" || item.conditionStatus === "Not Applicable") {
      cur.verified += 1;
    } else if (item.conditionStatus === "Damaged") {
      cur.damaged += 1;
    } else if (item.conditionStatus === "Missing") {
      cur.missing += 1;
    }
    itemStatsByInspection.set(item.verificationId, cur);
  }

  const inspections: ReportInspection[] = inspectionRows.map((row) => {
    const room = roomById.get(row.roomId);
    const statusLower = row.overallStatus.toLowerCase();
    const isIncomplete = statusLower.includes("pend") || statusLower.includes("progress");
    const createdMs = row.createdAt.getTime();
    const updatedMs = row.updatedAt.getTime();
    const diffMins = isIncomplete
      ? null
      : Math.max(0, Math.round((updatedMs - createdMs) / 60000));
    const itemStats = itemStatsByInspection.get(row.id) ?? {
      verified: 0,
      damaged: 0,
      missing: 0,
      total: 0,
    };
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
      verifiedItems: itemStats.verified,
      damagedItems: itemStats.damaged,
      missingItems: itemStats.missing,
      totalItems: itemStats.total,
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
    invoices: reportInvoices,
    otaReservations: reportOtaReservations,
    channels,
    inspections,
    gstSettings: {
      accommodationHsnCode: gstSettings.accommodationHsnCode,
      gstTaxPercentage: gstSettings.gstTaxPercentage,
      termsAndConditions: gstSettings.termsAndConditions,
      defaultFooter: gstSettings.defaultFooter,
    },
  };
}
