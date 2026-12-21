import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  auditLogs,
  hotels,
  miscellaneousCharges,
  otaReservations,
  roomAllocations,
  roomCategories,
  roomInspectionsVerifications,
  rooms,
  walkInBookings,
} from "@/lib/db/domain-schema";
import type { RoomStatus } from "@/lib/rooms/rules";
import type { DbOrTx } from "@/server/repositories/room-repository";

export type CheckoutWalkInRow = {
  walkInId: string;
  allocationId: string | null;
  hotelId: string;
  hotelName: string;
  hotelCheckOutTime: string | null;
  roomId: string;
  roomNumber: string;
  roomFloor: string;
  roomStatus: RoomStatus;
  categoryId: string;
  categoryName: string;
  bookingCode: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  allocationSource: "walk_in" | "direct" | "ota" | "corporate" | "group" | null;
  channelName: string | null;
  checkInDate: string;
  checkOutDate: string;
  bookingStatus: "confirmed" | "checked_in" | "checked_out" | "cancelled";
  paymentMode: string;
  paymentCategory: string;
  gstApplicable: boolean;
  taxExemptionReason: string | null;
  advanceAmount: string;
  totalPayable: string;
  nightlyRate: string;
  roomTariff: string;
  gstAmount: string;
  adults: number;
  children: number;
  actualCheckInAt: Date | null;
  updatedAt: Date;
  createdAt: Date;
};

export type CheckoutAllocationRow = {
  allocationId: string;
  hotelId: string;
  hotelName: string;
  hotelCheckOutTime: string | null;
  roomId: string;
  roomNumber: string;
  roomFloor: string;
  roomStatus: RoomStatus;
  categoryId: string;
  categoryName: string;
  categoryBaseRate: string;
  bookingCode: string;
  guestName: string;
  guestPhone: string | null;
  guestEmail: string | null;
  otaGrossAmount: string | null;
  otaPaymentType: "ota_prepaid" | "pay_at_hotel" | null;
  source: "walk_in" | "direct" | "ota" | "corporate" | "group";
  channelName: string | null;
  checkInDate: string;
  checkOutDate: string;
  status: "confirmed" | "checked_in" | "checked_out" | "cancelled";
  actualCheckInAt: Date | null;
  notes: string | null;
  updatedAt: Date;
  createdAt: Date;
};

export type CheckoutMiscChargeRow = {
  id: string;
  chargeCode: string;
  hotelId: string;
  roomId: string | null;
  roomNumber: string;
  bookingRef: string | null;
  chargeCategory: string;
  description: string;
  gstRate: number;
  amount: number;
  folioStatus: string;
  createdAt: Date;
};

export type CheckoutInspectionRow = {
  id: string;
  hotelId: string;
  roomId: string;
  roomNumber: string;
  inspectionType: string;
  reservationRef: string | null;
  overallStatus: string;
  remarks: string | null;
  updatedAt: Date;
};

export type CheckoutAuditRow = {
  entityId: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
};

export async function listCheckoutSourceRecords(
  hotelIds: string[],
  executor: DbOrTx = db,
): Promise<{
  walkIns: CheckoutWalkInRow[];
  allocations: CheckoutAllocationRow[];
  miscCharges: CheckoutMiscChargeRow[];
  inspections: CheckoutInspectionRow[];
  checkoutAudits: CheckoutAuditRow[];
}> {
  if (hotelIds.length === 0) {
    return {
      walkIns: [],
      allocations: [],
      miscCharges: [],
      inspections: [],
      checkoutAudits: [],
    };
  }

  const [walkIns, allocations, miscCharges, inspections, checkoutAudits] = await Promise.all([
    executor
      .select({
        walkInId: walkInBookings.id,
        allocationId: walkInBookings.allocationId,
        hotelId: walkInBookings.hotelId,
        hotelName: hotels.name,
        hotelCheckOutTime: hotels.checkOutTime,
        roomId: walkInBookings.roomId,
        roomNumber: rooms.roomNumber,
        roomFloor: rooms.floor,
        roomStatus: rooms.status,
        categoryId: walkInBookings.categoryId,
        categoryName: roomCategories.name,
        bookingCode: walkInBookings.bookingCode,
        guestName: walkInBookings.guestName,
        guestPhone: walkInBookings.guestPhone,
        guestEmail: walkInBookings.guestEmail,
        allocationSource: roomAllocations.source,
        channelName: roomAllocations.channelName,
        checkInDate: walkInBookings.checkInDate,
        checkOutDate: walkInBookings.checkOutDate,
        bookingStatus: walkInBookings.bookingStatus,
        paymentMode: walkInBookings.paymentMode,
        paymentCategory: walkInBookings.paymentCategory,
        gstApplicable: walkInBookings.gstApplicable,
        taxExemptionReason: walkInBookings.taxExemptionReason,
        advanceAmount: walkInBookings.advanceAmount,
        totalPayable: walkInBookings.totalPayable,
        nightlyRate: walkInBookings.nightlyRate,
        roomTariff: walkInBookings.roomTariff,
        gstAmount: walkInBookings.gstAmount,
        adults: walkInBookings.adults,
        children: walkInBookings.children,
        actualCheckInAt: walkInBookings.actualCheckInAt,
        updatedAt: walkInBookings.updatedAt,
        createdAt: walkInBookings.createdAt,
      })
      .from(walkInBookings)
      .innerJoin(hotels, eq(walkInBookings.hotelId, hotels.id))
      .innerJoin(rooms, eq(walkInBookings.roomId, rooms.id))
      .innerJoin(roomCategories, eq(walkInBookings.categoryId, roomCategories.id))
      .leftJoin(roomAllocations, eq(walkInBookings.allocationId, roomAllocations.id))
      .where(
        and(
          inArray(walkInBookings.hotelId, hotelIds),
          eq(walkInBookings.bookingStatus, "checked_in"),
        ),
      )
      .orderBy(walkInBookings.checkOutDate, desc(walkInBookings.createdAt)),

    executor
      .select({
        allocationId: roomAllocations.id,
        hotelId: roomAllocations.hotelId,
        hotelName: hotels.name,
        hotelCheckOutTime: hotels.checkOutTime,
        roomId: roomAllocations.roomId,
        roomNumber: rooms.roomNumber,
        roomFloor: rooms.floor,
        roomStatus: rooms.status,
        categoryId: roomAllocations.categoryId,
        categoryName: roomCategories.name,
        categoryBaseRate: roomCategories.baseRate,
        bookingCode: roomAllocations.reservationCode,
        guestName: roomAllocations.guestName,
        guestPhone: otaReservations.guestPhone,
        guestEmail: otaReservations.guestEmail,
        otaGrossAmount: otaReservations.grossAmount,
        otaPaymentType: otaReservations.paymentCollectionType,
        source: roomAllocations.source,
        channelName: roomAllocations.channelName,
        checkInDate: roomAllocations.checkInDate,
        checkOutDate: roomAllocations.checkOutDate,
        status: roomAllocations.status,
        actualCheckInAt: roomAllocations.actualCheckInAt,
        notes: roomAllocations.notes,
        updatedAt: roomAllocations.updatedAt,
        createdAt: roomAllocations.createdAt,
      })
      .from(roomAllocations)
      .innerJoin(hotels, eq(roomAllocations.hotelId, hotels.id))
      .innerJoin(rooms, eq(roomAllocations.roomId, rooms.id))
      .innerJoin(roomCategories, eq(roomAllocations.categoryId, roomCategories.id))
      .leftJoin(otaReservations, eq(otaReservations.allocationId, roomAllocations.id))
      .where(
        and(
          inArray(roomAllocations.hotelId, hotelIds),
          eq(roomAllocations.status, "checked_in"),
        ),
      )
      .orderBy(roomAllocations.checkOutDate, desc(roomAllocations.createdAt)),

    executor
      .select({
        id: miscellaneousCharges.id,
        chargeCode: miscellaneousCharges.chargeCode,
        hotelId: miscellaneousCharges.hotelId,
        roomId: miscellaneousCharges.roomId,
        roomNumber: miscellaneousCharges.roomNumber,
        bookingRef: miscellaneousCharges.bookingRef,
        chargeCategory: miscellaneousCharges.chargeCategory,
        description: miscellaneousCharges.description,
        gstRate: miscellaneousCharges.gstRate,
        amount: miscellaneousCharges.amount,
        folioStatus: miscellaneousCharges.folioStatus,
        createdAt: miscellaneousCharges.createdAt,
      })
      .from(miscellaneousCharges)
      .where(
        and(
          inArray(miscellaneousCharges.hotelId, hotelIds),
          ne(miscellaneousCharges.folioStatus, "Voided"),
        ),
      )
      .orderBy(desc(miscellaneousCharges.createdAt)),

    executor
      .select({
        id: roomInspectionsVerifications.id,
        hotelId: roomInspectionsVerifications.hotelId,
        roomId: roomInspectionsVerifications.roomId,
        roomNumber: roomInspectionsVerifications.roomNumber,
        inspectionType: roomInspectionsVerifications.inspectionType,
        reservationRef: roomInspectionsVerifications.reservationRef,
        overallStatus: roomInspectionsVerifications.overallStatus,
        remarks: roomInspectionsVerifications.remarks,
        updatedAt: roomInspectionsVerifications.updatedAt,
      })
      .from(roomInspectionsVerifications)
      .where(inArray(roomInspectionsVerifications.hotelId, hotelIds))
      .orderBy(desc(roomInspectionsVerifications.updatedAt)),

    executor
      .select({
        entityId: auditLogs.entityId,
        metadata: auditLogs.metadata,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .where(
        and(
          inArray(auditLogs.hotelId, hotelIds),
          eq(auditLogs.action, "checkouts.complete"),
        ),
      )
      .orderBy(desc(auditLogs.createdAt)),
  ]);

  return { walkIns, allocations, miscCharges, inspections, checkoutAudits };
}
