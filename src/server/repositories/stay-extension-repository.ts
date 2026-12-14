import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  hotels,
  otaReservations,
  roomAllocations,
  roomBlocks,
  roomCategories,
  roomRatePlans,
  rooms,
  stayExtensions,
  walkInBookings,
} from "@/lib/db/domain-schema";
import type { RoomStatus } from "@/lib/rooms/rules";
import type { DbOrTx } from "@/server/repositories/room-repository";

export type CheckedInWalkInStayRow = {
  walkInId: string;
  allocationId: string | null;
  hotelId: string;
  hotelName: string;
  hotelCheckOutTime: string | null;
  categoryId: string;
  categoryName: string;
  categoryBaseRate: string;
  roomId: string;
  roomNumber: string;
  roomFloor: string;
  roomStatus: RoomStatus;
  bookingCode: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  checkInDate: string;
  checkOutDate: string;
  nightlyRate: string;
  roomTariff: string;
  gstAmount: string;
  totalPayable: string;
};

export type CheckedInAllocationStayRow = {
  allocationId: string;
  hotelId: string;
  hotelName: string;
  hotelCheckOutTime: string | null;
  categoryId: string;
  categoryName: string;
  categoryBaseRate: string;
  roomId: string;
  roomNumber: string;
  roomFloor: string;
  roomStatus: RoomStatus;
  bookingCode: string;
  guestName: string;
  guestPhone: string | null;
  guestEmail: string | null;
  otaGrossAmount: string | null;
  checkInDate: string;
  checkOutDate: string;
  notes: string | null;
};

export type ExtensionRecordRow = {
  id: string;
  hotelId: string;
  hotelName: string;
  walkInBookingId: string | null;
  allocationId: string | null;
  bookingCode: string;
  guestName: string;
  categoryId: string;
  categoryName: string;
  originalRoomId: string;
  assignedRoomId: string;
  previousCheckoutDate: string;
  previousCheckoutTime: string;
  requestedCheckoutDate: string;
  requestedCheckoutTime: string;
  hotelCheckInTime: string | null;
  walkInCheckInDate: string | null;
  walkInActualCheckInAt: Date | null;
  allocCheckInDate: string | null;
  allocActualCheckInAt: Date | null;
  extraNights: number;
  nightlyRate: string;
  additionalTariff: string;
  additionalGst: string;
  additionalCharges: string;
  availabilityNote: string | null;
  status: string;
  remarks: string | null;
  rejectionReason: string | null;
  requestedBy: string | null;
  requestedByName: string | null;
  approvedBy: string | null;
  approvedByName: string | null;
  approvedAt: Date | null;
  rejectedBy: string | null;
  rejectedByName: string | null;
  rejectedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type ExtensionRoomRow = {
  id: string;
  hotelId: string;
  categoryId: string;
  categoryName: string;
  roomNumber: string;
  floor: string;
  status: RoomStatus;
  isActive: boolean;
};

export async function listStayExtensionSourceData(
  hotelIds: string[],
  executor: DbOrTx = db,
) {
  if (hotelIds.length === 0) {
    return {
      walkInStays: [] as CheckedInWalkInStayRow[],
      allocationStays: [] as CheckedInAllocationStayRow[],
      extensions: [] as ExtensionRecordRow[],
      roomsList: [] as ExtensionRoomRow[],
      activeAllocations: [] as Array<{
        id: string;
        hotelId: string;
        roomId: string;
        reservationCode: string;
        checkInDate: string;
        checkOutDate: string;
        status: string;
      }>,
      activeBlocks: [] as Array<{
        id: string;
        roomId: string;
        startDate: string;
        endDate: string;
        reason: string;
      }>,
      activeRatePlans: [] as Array<{
        id: string;
        hotelId: string;
        roomCategoryId: string;
        weekdayRate: string;
        weekendRate: string;
        effectiveFrom: string;
        effectiveUntil: string;
      }>,
    };
  }

  const [
    walkInStays,
    allocationStays,
    extensions,
    roomsList,
    activeAllocations,
    activeBlocks,
    activeRatePlans,
  ] = await Promise.all([
    executor
      .select({
        walkInId: walkInBookings.id,
        allocationId: walkInBookings.allocationId,
        hotelId: walkInBookings.hotelId,
        hotelName: hotels.name,
        hotelCheckOutTime: hotels.checkOutTime,
        categoryId: walkInBookings.categoryId,
        categoryName: roomCategories.name,
        categoryBaseRate: roomCategories.baseRate,
        roomId: walkInBookings.roomId,
        roomNumber: rooms.roomNumber,
        roomFloor: rooms.floor,
        roomStatus: rooms.status,
        bookingCode: walkInBookings.bookingCode,
        guestName: walkInBookings.guestName,
        guestPhone: walkInBookings.guestPhone,
        guestEmail: walkInBookings.guestEmail,
        checkInDate: walkInBookings.checkInDate,
        checkOutDate: walkInBookings.checkOutDate,
        nightlyRate: walkInBookings.nightlyRate,
        roomTariff: walkInBookings.roomTariff,
        gstAmount: walkInBookings.gstAmount,
        totalPayable: walkInBookings.totalPayable,
      })
      .from(walkInBookings)
      .innerJoin(hotels, eq(walkInBookings.hotelId, hotels.id))
      .innerJoin(rooms, eq(walkInBookings.roomId, rooms.id))
      .innerJoin(roomCategories, eq(walkInBookings.categoryId, roomCategories.id))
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
        categoryId: roomAllocations.categoryId,
        categoryName: roomCategories.name,
        categoryBaseRate: roomCategories.baseRate,
        roomId: roomAllocations.roomId,
        roomNumber: rooms.roomNumber,
        roomFloor: rooms.floor,
        roomStatus: rooms.status,
        bookingCode: roomAllocations.reservationCode,
        guestName: roomAllocations.guestName,
        guestPhone: otaReservations.guestPhone,
        guestEmail: otaReservations.guestEmail,
        otaGrossAmount: otaReservations.grossAmount,
        checkInDate: roomAllocations.checkInDate,
        checkOutDate: roomAllocations.checkOutDate,
        notes: roomAllocations.notes,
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
        id: stayExtensions.id,
        hotelId: stayExtensions.hotelId,
        hotelName: hotels.name,
        walkInBookingId: stayExtensions.walkInBookingId,
        allocationId: stayExtensions.allocationId,
        bookingCode: stayExtensions.bookingCode,
        guestName: stayExtensions.guestName,
        categoryId: stayExtensions.categoryId,
        categoryName: roomCategories.name,
        originalRoomId: stayExtensions.originalRoomId,
        assignedRoomId: stayExtensions.assignedRoomId,
        previousCheckoutDate: stayExtensions.previousCheckoutDate,
        previousCheckoutTime: stayExtensions.previousCheckoutTime,
        requestedCheckoutDate: stayExtensions.requestedCheckoutDate,
        requestedCheckoutTime: stayExtensions.requestedCheckoutTime,
        hotelCheckInTime: hotels.checkInTime,
        walkInCheckInDate: walkInBookings.checkInDate,
        walkInActualCheckInAt: walkInBookings.actualCheckInAt,
        allocCheckInDate: roomAllocations.checkInDate,
        allocActualCheckInAt: roomAllocations.actualCheckInAt,
        extraNights: stayExtensions.extraNights,
        nightlyRate: stayExtensions.nightlyRate,
        additionalTariff: stayExtensions.additionalTariff,
        additionalGst: stayExtensions.additionalGst,
        additionalCharges: stayExtensions.additionalCharges,
        availabilityNote: stayExtensions.availabilityNote,
        status: stayExtensions.status,
        remarks: stayExtensions.remarks,
        rejectionReason: stayExtensions.rejectionReason,
        requestedBy: stayExtensions.requestedBy,
        requestedByName: stayExtensions.requestedByName,
        approvedBy: stayExtensions.approvedBy,
        approvedByName: stayExtensions.approvedByName,
        approvedAt: stayExtensions.approvedAt,
        rejectedBy: stayExtensions.rejectedBy,
        rejectedByName: stayExtensions.rejectedByName,
        rejectedAt: stayExtensions.rejectedAt,
        createdAt: stayExtensions.createdAt,
        updatedAt: stayExtensions.updatedAt,
      })
      .from(stayExtensions)
      .innerJoin(hotels, eq(stayExtensions.hotelId, hotels.id))
      .innerJoin(roomCategories, eq(stayExtensions.categoryId, roomCategories.id))
      .leftJoin(walkInBookings, eq(stayExtensions.walkInBookingId, walkInBookings.id))
      .leftJoin(roomAllocations, eq(stayExtensions.allocationId, roomAllocations.id))
      .where(inArray(stayExtensions.hotelId, hotelIds))
      .orderBy(desc(stayExtensions.createdAt)),

    executor
      .select({
        id: rooms.id,
        hotelId: rooms.hotelId,
        categoryId: rooms.categoryId,
        categoryName: roomCategories.name,
        roomNumber: rooms.roomNumber,
        floor: rooms.floor,
        status: rooms.status,
        isActive: rooms.isActive,
      })
      .from(rooms)
      .innerJoin(roomCategories, eq(rooms.categoryId, roomCategories.id))
      .where(and(inArray(rooms.hotelId, hotelIds), eq(rooms.isActive, true)))
      .orderBy(rooms.roomNumber),

    executor
      .select({
        id: roomAllocations.id,
        hotelId: roomAllocations.hotelId,
        roomId: roomAllocations.roomId,
        reservationCode: roomAllocations.reservationCode,
        checkInDate: roomAllocations.checkInDate,
        checkOutDate: roomAllocations.checkOutDate,
        status: roomAllocations.status,
      })
      .from(roomAllocations)
      .where(
        and(
          inArray(roomAllocations.hotelId, hotelIds),
          inArray(roomAllocations.status, ["confirmed", "checked_in"]),
        ),
      ),

    executor
      .select({
        id: roomBlocks.id,
        roomId: roomBlocks.roomId,
        startDate: roomBlocks.startDate,
        endDate: roomBlocks.endDate,
        reason: roomBlocks.reason,
      })
      .from(roomBlocks)
      .where(and(inArray(roomBlocks.hotelId, hotelIds), eq(roomBlocks.status, "active"))),

    executor
      .select({
        id: roomRatePlans.id,
        hotelId: roomRatePlans.hotelId,
        roomCategoryId: roomRatePlans.roomCategoryId,
        weekdayRate: roomRatePlans.weekdayRate,
        weekendRate: roomRatePlans.weekendRate,
        effectiveFrom: roomRatePlans.effectiveFrom,
        effectiveUntil: roomRatePlans.effectiveUntil,
      })
      .from(roomRatePlans)
      .where(and(inArray(roomRatePlans.hotelId, hotelIds), eq(roomRatePlans.status, "active"))),
  ]);

  return {
    walkInStays,
    allocationStays,
    extensions,
    roomsList,
    activeAllocations,
    activeBlocks,
    activeRatePlans,
  };
}
