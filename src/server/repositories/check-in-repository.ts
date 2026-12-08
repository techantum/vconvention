import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  hotels,
  otaReservations,
  roomAllocations,
  roomBlocks,
  roomCategories,
  rooms,
  walkInBookings,
} from "@/lib/db/domain-schema";
import type { RoomStatus } from "@/lib/rooms/rules";
import type { DbOrTx } from "@/server/repositories/room-repository";

export type CheckInWalkInRow = {
  walkInId: string;
  allocationId: string | null;
  hotelId: string;
  hotelName: string;
  hotelCheckInTime: string | null;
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
  advanceAmount: string;
  totalPayable: string;
  adults: number;
  children: number;
  idProofType: string;
  specialRequests: string | null;
  actualCheckInAt: Date | null;
  createdAt: Date;
};

export type CheckInAllocationRow = {
  allocationId: string;
  hotelId: string;
  hotelName: string;
  hotelCheckInTime: string | null;
  roomId: string;
  roomNumber: string;
  roomFloor: string;
  roomStatus: RoomStatus;
  categoryId: string;
  categoryName: string;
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
  createdAt: Date;
};

export type CheckInOtaUnassignedRow = {
  otaReservationId: string;
  hotelId: string;
  hotelName: string;
  hotelCheckInTime: string | null;
  categoryId: string | null;
  categoryName: string | null;
  bookingCode: string;
  channelName: string;
  guestName: string;
  guestPhone: string | null;
  guestEmail: string | null;
  checkInDate: string;
  checkOutDate: string;
  adults: number;
  children: number;
  grossAmount: string;
  paymentCollectionType: "ota_prepaid" | "pay_at_hotel";
  bookingStatus: "new" | "modified" | "cancelled";
  createdAt: Date;
};

export type CheckInRoomCandidateRow = {
  id: string;
  hotelId: string;
  categoryId: string;
  categoryName: string;
  roomNumber: string;
  floor: string;
  status: RoomStatus;
  isActive: boolean;
};

export async function listCheckInSourceRecords(
  hotelIds: string[],
  executor: DbOrTx = db,
): Promise<{
  walkIns: CheckInWalkInRow[];
  allocations: CheckInAllocationRow[];
  unassignedOtas: CheckInOtaUnassignedRow[];
  roomsList: CheckInRoomCandidateRow[];
  activeAllocations: Array<{
    id: string;
    roomId: string;
    checkInDate: string;
    checkOutDate: string;
    status: string;
  }>;
  activeBlocks: Array<{
    roomId: string;
    startDate: string;
    endDate: string;
    status: string;
  }>;
}> {
  if (hotelIds.length === 0) {
    return {
      walkIns: [],
      allocations: [],
      unassignedOtas: [],
      roomsList: [],
      activeAllocations: [],
      activeBlocks: [],
    };
  }

  const [walkIns, allocations, unassignedOtas, roomsList, activeAllocations, activeBlocks] =
    await Promise.all([
      executor
        .select({
          walkInId: walkInBookings.id,
          allocationId: walkInBookings.allocationId,
          hotelId: walkInBookings.hotelId,
          hotelName: hotels.name,
          hotelCheckInTime: hotels.checkInTime,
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
          advanceAmount: walkInBookings.advanceAmount,
          totalPayable: walkInBookings.totalPayable,
          adults: walkInBookings.adults,
          children: walkInBookings.children,
          idProofType: walkInBookings.idProofType,
          specialRequests: walkInBookings.specialRequests,
          actualCheckInAt: walkInBookings.actualCheckInAt,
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
            inArray(walkInBookings.bookingStatus, ["confirmed", "checked_in"]),
          ),
        )
        .orderBy(asc(walkInBookings.checkInDate), desc(walkInBookings.createdAt)),

      executor
        .select({
          allocationId: roomAllocations.id,
          hotelId: roomAllocations.hotelId,
          hotelName: hotels.name,
          hotelCheckInTime: hotels.checkInTime,
          roomId: roomAllocations.roomId,
          roomNumber: rooms.roomNumber,
          roomFloor: rooms.floor,
          roomStatus: rooms.status,
          categoryId: roomAllocations.categoryId,
          categoryName: roomCategories.name,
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
            inArray(roomAllocations.status, ["confirmed", "checked_in"]),
          ),
        )
        .orderBy(asc(roomAllocations.checkInDate), desc(roomAllocations.createdAt)),

      executor
        .select({
          otaReservationId: otaReservations.id,
          hotelId: otaReservations.hotelId,
          hotelName: hotels.name,
          hotelCheckInTime: hotels.checkInTime,
          categoryId: otaReservations.roomCategoryId,
          categoryName: roomCategories.name,
          bookingCode: otaReservations.externalBookingId,
          channelName: otaReservations.channelName,
          guestName: otaReservations.guestName,
          guestPhone: otaReservations.guestPhone,
          guestEmail: otaReservations.guestEmail,
          checkInDate: otaReservations.checkInDate,
          checkOutDate: otaReservations.checkOutDate,
          adults: otaReservations.adults,
          children: otaReservations.children,
          grossAmount: otaReservations.grossAmount,
          paymentCollectionType: otaReservations.paymentCollectionType,
          bookingStatus: otaReservations.bookingStatus,
          createdAt: otaReservations.createdAt,
        })
        .from(otaReservations)
        .innerJoin(hotels, eq(otaReservations.hotelId, hotels.id))
        .leftJoin(roomCategories, eq(otaReservations.roomCategoryId, roomCategories.id))
        .where(
          and(
            inArray(otaReservations.hotelId, hotelIds),
            isNull(otaReservations.allocationId),
            inArray(otaReservations.bookingStatus, ["new", "modified"]),
          ),
        )
        .orderBy(asc(otaReservations.checkInDate), desc(otaReservations.createdAt)),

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
        .orderBy(asc(rooms.roomNumber)),

      executor
        .select({
          id: roomAllocations.id,
          roomId: roomAllocations.roomId,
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
          roomId: roomBlocks.roomId,
          startDate: roomBlocks.startDate,
          endDate: roomBlocks.endDate,
          status: roomBlocks.status,
        })
        .from(roomBlocks)
        .where(and(inArray(roomBlocks.hotelId, hotelIds), eq(roomBlocks.status, "active"))),
    ]);

  return {
    walkIns,
    allocations,
    unassignedOtas,
    roomsList,
    activeAllocations,
    activeBlocks,
  };
}
