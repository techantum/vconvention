import { desc, eq, inArray, or } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  hotels,
  roomAllocations,
  roomCategories,
  rooms,
  walkInBookings,
} from "@/lib/db/domain-schema";
import type { DbOrTx } from "@/server/repositories/room-repository";

export type JoinedReservationRow = {
  id: string;
  walkInId: string | null;
  allocationId: string | null;
  hotelId: string;
  hotelName: string;
  hotelCode: string;
  roomId: string;
  roomNumber: string;
  roomFloor: string;
  categoryId: string;
  categoryName: string;
  categoryCode: string;
  bookingCode: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  source: "walk_in" | "direct" | "ota" | "corporate" | "group";
  channelName: string | null;
  checkInDate: string;
  checkOutDate: string;
  status: "confirmed" | "checked_in" | "checked_out" | "cancelled";
  paymentMode: string;
  advanceAmount: string;
  totalPayable: string;
  nightlyRate: string;
  roomTariff: string;
  gstAmount: string;
  adults: number;
  children: number;
  idProofType: string;
  specialRequests: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export async function listReservationsForHotels(
  hotelIds: string[],
  executor: DbOrTx = db,
): Promise<JoinedReservationRow[]> {
  if (hotelIds.length === 0) return [];

  const [walkInRows, allocationRows] = await Promise.all([
    executor
      .select({
        walkInId: walkInBookings.id,
        allocationId: walkInBookings.allocationId,
        hotelId: walkInBookings.hotelId,
        hotelName: hotels.name,
        hotelCode: hotels.code,
        roomId: walkInBookings.roomId,
        roomNumber: rooms.roomNumber,
        roomFloor: rooms.floor,
        categoryId: walkInBookings.categoryId,
        categoryName: roomCategories.name,
        categoryCode: roomCategories.code,
        bookingCode: walkInBookings.bookingCode,
        guestName: walkInBookings.guestName,
        guestPhone: walkInBookings.guestPhone,
        guestEmail: walkInBookings.guestEmail,
        allocationSource: roomAllocations.source,
        channelName: roomAllocations.channelName,
        checkInDate: walkInBookings.checkInDate,
        checkOutDate: walkInBookings.checkOutDate,
        status: walkInBookings.bookingStatus,
        paymentMode: walkInBookings.paymentMode,
        advanceAmount: walkInBookings.advanceAmount,
        totalPayable: walkInBookings.totalPayable,
        nightlyRate: walkInBookings.nightlyRate,
        roomTariff: walkInBookings.roomTariff,
        gstAmount: walkInBookings.gstAmount,
        adults: walkInBookings.adults,
        children: walkInBookings.children,
        idProofType: walkInBookings.idProofType,
        specialRequests: walkInBookings.specialRequests,
        createdAt: walkInBookings.createdAt,
        updatedAt: walkInBookings.updatedAt,
      })
      .from(walkInBookings)
      .innerJoin(hotels, eq(walkInBookings.hotelId, hotels.id))
      .innerJoin(rooms, eq(walkInBookings.roomId, rooms.id))
      .innerJoin(roomCategories, eq(walkInBookings.categoryId, roomCategories.id))
      .leftJoin(roomAllocations, eq(walkInBookings.allocationId, roomAllocations.id))
      .where(inArray(walkInBookings.hotelId, hotelIds))
      .orderBy(desc(walkInBookings.createdAt)),

    executor
      .select({
        allocationId: roomAllocations.id,
        hotelId: roomAllocations.hotelId,
        hotelName: hotels.name,
        hotelCode: hotels.code,
        roomId: roomAllocations.roomId,
        roomNumber: rooms.roomNumber,
        roomFloor: rooms.floor,
        categoryId: roomAllocations.categoryId,
        categoryName: roomCategories.name,
        categoryCode: roomCategories.code,
        categoryBaseRate: roomCategories.baseRate,
        bookingCode: roomAllocations.reservationCode,
        guestName: roomAllocations.guestName,
        source: roomAllocations.source,
        channelName: roomAllocations.channelName,
        checkInDate: roomAllocations.checkInDate,
        checkOutDate: roomAllocations.checkOutDate,
        status: roomAllocations.status,
        createdAt: roomAllocations.createdAt,
        updatedAt: roomAllocations.updatedAt,
      })
      .from(roomAllocations)
      .innerJoin(hotels, eq(roomAllocations.hotelId, hotels.id))
      .innerJoin(rooms, eq(roomAllocations.roomId, rooms.id))
      .innerJoin(roomCategories, eq(roomAllocations.categoryId, roomCategories.id))
      .where(inArray(roomAllocations.hotelId, hotelIds))
      .orderBy(desc(roomAllocations.createdAt)),
  ]);

  const linkedAllocationIds = new Set<string>();
  const combined: JoinedReservationRow[] = [];

  for (const row of walkInRows) {
    if (row.allocationId) {
      linkedAllocationIds.add(row.allocationId);
    }
    combined.push({
      id: row.walkInId,
      walkInId: row.walkInId,
      allocationId: row.allocationId,
      hotelId: row.hotelId,
      hotelName: row.hotelName,
      hotelCode: row.hotelCode,
      roomId: row.roomId,
      roomNumber: row.roomNumber,
      roomFloor: row.roomFloor,
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      categoryCode: row.categoryCode,
      bookingCode: row.bookingCode,
      guestName: row.guestName,
      guestPhone: row.guestPhone,
      guestEmail: row.guestEmail,
      source: row.allocationSource ?? "walk_in",
      channelName: row.channelName ?? "Front Desk Walk-In",
      checkInDate: row.checkInDate,
      checkOutDate: row.checkOutDate,
      status: row.status,
      paymentMode: row.paymentMode,
      advanceAmount: row.advanceAmount,
      totalPayable: row.totalPayable,
      nightlyRate: row.nightlyRate,
      roomTariff: row.roomTariff,
      gstAmount: row.gstAmount,
      adults: row.adults,
      children: row.children,
      idProofType: row.idProofType,
      specialRequests: row.specialRequests,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }

  for (const alloc of allocationRows) {
    if (linkedAllocationIds.has(alloc.allocationId)) continue;
    combined.push({
      id: alloc.allocationId,
      walkInId: null,
      allocationId: alloc.allocationId,
      hotelId: alloc.hotelId,
      hotelName: alloc.hotelName,
      hotelCode: alloc.hotelCode,
      roomId: alloc.roomId,
      roomNumber: alloc.roomNumber,
      roomFloor: alloc.roomFloor,
      categoryId: alloc.categoryId,
      categoryName: alloc.categoryName,
      categoryCode: alloc.categoryCode,
      bookingCode: alloc.bookingCode,
      guestName: alloc.guestName,
      guestPhone: "",
      guestEmail: "",
      source: alloc.source,
      channelName: alloc.channelName,
      checkInDate: alloc.checkInDate,
      checkOutDate: alloc.checkOutDate,
      status: alloc.status,
      paymentMode: "upi",
      advanceAmount: String(alloc.categoryBaseRate ?? "0"),
      totalPayable: String(alloc.categoryBaseRate ?? "0"),
      nightlyRate: String(alloc.categoryBaseRate ?? "0"),
      roomTariff: String(alloc.categoryBaseRate ?? "0"),
      gstAmount: "0",
      adults: 1,
      children: 0,
      idProofType: "aadhaar",
      specialRequests: null,
      createdAt: alloc.createdAt,
      updatedAt: alloc.updatedAt,
    });
  }

  combined.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return combined;
}

export async function findReservationById(
  reservationId: string,
  executor: DbOrTx = db,
): Promise<JoinedReservationRow | null> {
  const [walkInRow] = await executor
    .select({
      walkInId: walkInBookings.id,
      allocationId: walkInBookings.allocationId,
      hotelId: walkInBookings.hotelId,
      hotelName: hotels.name,
      hotelCode: hotels.code,
      roomId: walkInBookings.roomId,
      roomNumber: rooms.roomNumber,
      roomFloor: rooms.floor,
      categoryId: walkInBookings.categoryId,
      categoryName: roomCategories.name,
      categoryCode: roomCategories.code,
      bookingCode: walkInBookings.bookingCode,
      guestName: walkInBookings.guestName,
      guestPhone: walkInBookings.guestPhone,
      guestEmail: walkInBookings.guestEmail,
      allocationSource: roomAllocations.source,
      channelName: roomAllocations.channelName,
      checkInDate: walkInBookings.checkInDate,
      checkOutDate: walkInBookings.checkOutDate,
      status: walkInBookings.bookingStatus,
      paymentMode: walkInBookings.paymentMode,
      advanceAmount: walkInBookings.advanceAmount,
      totalPayable: walkInBookings.totalPayable,
      nightlyRate: walkInBookings.nightlyRate,
      roomTariff: walkInBookings.roomTariff,
      gstAmount: walkInBookings.gstAmount,
      adults: walkInBookings.adults,
      children: walkInBookings.children,
      idProofType: walkInBookings.idProofType,
      specialRequests: walkInBookings.specialRequests,
      createdAt: walkInBookings.createdAt,
      updatedAt: walkInBookings.updatedAt,
    })
    .from(walkInBookings)
    .innerJoin(hotels, eq(walkInBookings.hotelId, hotels.id))
    .innerJoin(rooms, eq(walkInBookings.roomId, rooms.id))
    .innerJoin(roomCategories, eq(walkInBookings.categoryId, roomCategories.id))
    .leftJoin(roomAllocations, eq(walkInBookings.allocationId, roomAllocations.id))
    .where(
      or(
        eq(walkInBookings.id, reservationId),
        eq(walkInBookings.allocationId, reservationId),
      ),
    )
    .limit(1);

  if (walkInRow) {
    return {
      id: walkInRow.walkInId,
      walkInId: walkInRow.walkInId,
      allocationId: walkInRow.allocationId,
      hotelId: walkInRow.hotelId,
      hotelName: walkInRow.hotelName,
      hotelCode: walkInRow.hotelCode,
      roomId: walkInRow.roomId,
      roomNumber: walkInRow.roomNumber,
      roomFloor: walkInRow.roomFloor,
      categoryId: walkInRow.categoryId,
      categoryName: walkInRow.categoryName,
      categoryCode: walkInRow.categoryCode,
      bookingCode: walkInRow.bookingCode,
      guestName: walkInRow.guestName,
      guestPhone: walkInRow.guestPhone,
      guestEmail: walkInRow.guestEmail,
      source: walkInRow.allocationSource ?? "walk_in",
      channelName: walkInRow.channelName ?? "Front Desk Walk-In",
      checkInDate: walkInRow.checkInDate,
      checkOutDate: walkInRow.checkOutDate,
      status: walkInRow.status,
      paymentMode: walkInRow.paymentMode,
      advanceAmount: walkInRow.advanceAmount,
      totalPayable: walkInRow.totalPayable,
      nightlyRate: walkInRow.nightlyRate,
      roomTariff: walkInRow.roomTariff,
      gstAmount: walkInRow.gstAmount,
      adults: walkInRow.adults,
      children: walkInRow.children,
      idProofType: walkInRow.idProofType,
      specialRequests: walkInRow.specialRequests,
      createdAt: walkInRow.createdAt,
      updatedAt: walkInRow.updatedAt,
    };
  }

  const [alloc] = await executor
    .select({
      allocationId: roomAllocations.id,
      hotelId: roomAllocations.hotelId,
      hotelName: hotels.name,
      hotelCode: hotels.code,
      roomId: roomAllocations.roomId,
      roomNumber: rooms.roomNumber,
      roomFloor: rooms.floor,
      categoryId: roomAllocations.categoryId,
      categoryName: roomCategories.name,
      categoryCode: roomCategories.code,
      categoryBaseRate: roomCategories.baseRate,
      bookingCode: roomAllocations.reservationCode,
      guestName: roomAllocations.guestName,
      source: roomAllocations.source,
      channelName: roomAllocations.channelName,
      checkInDate: roomAllocations.checkInDate,
      checkOutDate: roomAllocations.checkOutDate,
      status: roomAllocations.status,
      createdAt: roomAllocations.createdAt,
      updatedAt: roomAllocations.updatedAt,
    })
    .from(roomAllocations)
    .innerJoin(hotels, eq(roomAllocations.hotelId, hotels.id))
    .innerJoin(rooms, eq(roomAllocations.roomId, rooms.id))
    .innerJoin(roomCategories, eq(roomAllocations.categoryId, roomCategories.id))
    .where(eq(roomAllocations.id, reservationId))
    .limit(1);

  if (!alloc) return null;

  return {
    id: alloc.allocationId,
    walkInId: null,
    allocationId: alloc.allocationId,
    hotelId: alloc.hotelId,
    hotelName: alloc.hotelName,
    hotelCode: alloc.hotelCode,
    roomId: alloc.roomId,
    roomNumber: alloc.roomNumber,
    roomFloor: alloc.roomFloor,
    categoryId: alloc.categoryId,
    categoryName: alloc.categoryName,
    categoryCode: alloc.categoryCode,
    bookingCode: alloc.bookingCode,
    guestName: alloc.guestName,
    guestPhone: "",
    guestEmail: "",
    source: alloc.source,
    channelName: alloc.channelName,
    checkInDate: alloc.checkInDate,
    checkOutDate: alloc.checkOutDate,
    status: alloc.status,
    paymentMode: "upi",
    advanceAmount: String(alloc.categoryBaseRate ?? "0"),
    totalPayable: String(alloc.categoryBaseRate ?? "0"),
    nightlyRate: String(alloc.categoryBaseRate ?? "0"),
    roomTariff: String(alloc.categoryBaseRate ?? "0"),
    gstAmount: "0",
    adults: 1,
    children: 0,
    idProofType: "aadhaar",
    specialRequests: null,
    createdAt: alloc.createdAt,
    updatedAt: alloc.updatedAt,
  };
}
