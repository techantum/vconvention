import { and, desc, eq, inArray, or } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  hotels,
  otaReservations,
  paymentTransactions,
  roomAllocations,
  roomCategories,
  rooms,
  walkInBookings,
} from "@/lib/db/domain-schema";
import type { DbOrTx } from "@/server/repositories/room-repository";

function calcReservationNights(checkInDate: string, checkOutDate: string): number {
  const start = new Date(`${checkInDate}T00:00:00Z`).getTime();
  const end = new Date(`${checkOutDate}T00:00:00Z`).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 1;
  return Math.max(1, Math.round((end - start) / 86_400_000));
}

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
  paymentCollectionType?: "hotel_collected" | "ota_prepaid" | "pay_at_hotel";
  checkInDate: string;
  checkOutDate: string;
  status: "confirmed" | "checked_in" | "checked_out" | "cancelled";
  paymentMode: string;
  paymentCategory?: "online" | "offline";
  gstApplicable?: boolean;
  taxExemptionReason?: string | null;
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

  const [walkInRows, allocationRows, otaRows, allocPaymentRows] = await Promise.all([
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

    executor
      .select({
        hotelId: otaReservations.hotelId,
        allocationId: otaReservations.allocationId,
        externalBookingId: otaReservations.externalBookingId,
        guestPhone: otaReservations.guestPhone,
        guestEmail: otaReservations.guestEmail,
        grossAmount: otaReservations.grossAmount,
        paymentCollectionType: otaReservations.paymentCollectionType,
      })
      .from(otaReservations)
      .where(inArray(otaReservations.hotelId, hotelIds)),

    executor
      .select({
        allocationId: paymentTransactions.allocationId,
        amount: paymentTransactions.amount,
      })
      .from(paymentTransactions)
      .where(
        and(
          inArray(paymentTransactions.hotelId, hotelIds),
          inArray(paymentTransactions.status, ["succeeded", "captured"]),
        ),
      ),
  ]);

  const otaByAllocationId = new Map<string, (typeof otaRows)[number]>();
  const otaByRef = new Map<string, (typeof otaRows)[number]>();
  for (const ota of otaRows) {
    if (ota.allocationId) otaByAllocationId.set(ota.allocationId, ota);
    otaByRef.set(`${ota.hotelId}:${ota.externalBookingId}`, ota);
  }

  const paidByAllocationId = new Map<string, number>();
  for (const pay of allocPaymentRows) {
    if (pay.allocationId) {
      paidByAllocationId.set(
        pay.allocationId,
        (paidByAllocationId.get(pay.allocationId) ?? 0) + (Number(pay.amount) || 0),
      );
    }
  }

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
      paymentCollectionType: "hotel_collected",
      checkInDate: row.checkInDate,
      checkOutDate: row.checkOutDate,
      status: row.status,
      paymentMode: row.paymentMode,
      paymentCategory: row.paymentCategory === "offline" ? "offline" : "online",
      gstApplicable: Boolean(row.gstApplicable),
      taxExemptionReason: row.taxExemptionReason ?? null,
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
    const ota =
      otaByAllocationId.get(alloc.allocationId) ??
      otaByRef.get(`${alloc.hotelId}:${alloc.bookingCode}`);
    const nights = calcReservationNights(alloc.checkInDate, alloc.checkOutDate);
    const baseRate = Number(alloc.categoryBaseRate) || 0;
    const totalAmount = ota ? Number(ota.grossAmount) || nights * baseRate : nights * baseRate;
    const nightlyRate = nights > 0 ? totalAmount / nights : baseRate;
    const paymentCollectionType: "hotel_collected" | "ota_prepaid" | "pay_at_hotel" =
      ota?.paymentCollectionType === "ota_prepaid"
        ? "ota_prepaid"
        : ota?.paymentCollectionType === "pay_at_hotel"
          ? "pay_at_hotel"
          : "hotel_collected";
    const recordedPaid = paidByAllocationId.get(alloc.allocationId) ?? 0;
    const advanceAmount =
      paymentCollectionType === "ota_prepaid"
        ? Math.min(totalAmount, totalAmount)
        : alloc.status === "checked_out"
          ? totalAmount
          : recordedPaid;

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
      guestPhone: ota?.guestPhone ?? "",
      guestEmail: ota?.guestEmail ?? "",
      source: alloc.source,
      channelName: alloc.channelName,
      paymentCollectionType,
      checkInDate: alloc.checkInDate,
      checkOutDate: alloc.checkOutDate,
      status: alloc.status,
      paymentMode: paymentCollectionType === "ota_prepaid" ? "ota_prepaid" : "pay_at_hotel",
      advanceAmount: advanceAmount.toFixed(2),
      totalPayable: totalAmount.toFixed(2),
      nightlyRate: nightlyRate.toFixed(2),
      roomTariff: totalAmount.toFixed(2),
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
      paymentCategory: walkInRow.paymentCategory === "offline" ? "offline" : "online",
      gstApplicable: Boolean(walkInRow.gstApplicable),
      taxExemptionReason: walkInRow.taxExemptionReason ?? null,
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

  const [[ota], allocPayments] = await Promise.all([
    executor
      .select({
        guestPhone: otaReservations.guestPhone,
        guestEmail: otaReservations.guestEmail,
        grossAmount: otaReservations.grossAmount,
        paymentCollectionType: otaReservations.paymentCollectionType,
      })
      .from(otaReservations)
      .where(
        and(
          eq(otaReservations.hotelId, alloc.hotelId),
          or(
            eq(otaReservations.allocationId, alloc.allocationId),
            eq(otaReservations.externalBookingId, alloc.bookingCode),
          ),
        ),
      )
      .limit(1),
    executor
      .select({ amount: paymentTransactions.amount })
      .from(paymentTransactions)
      .where(
        and(
          eq(paymentTransactions.allocationId, alloc.allocationId),
          inArray(paymentTransactions.status, ["succeeded", "captured"]),
        ),
      ),
  ]);

  const nights = calcReservationNights(alloc.checkInDate, alloc.checkOutDate);
  const baseRate = Number(alloc.categoryBaseRate) || 0;
  const totalAmount = ota ? Number(ota.grossAmount) || nights * baseRate : nights * baseRate;
  const nightlyRate = nights > 0 ? totalAmount / nights : baseRate;
  const paymentCollectionType: "hotel_collected" | "ota_prepaid" | "pay_at_hotel" =
    ota?.paymentCollectionType === "ota_prepaid"
      ? "ota_prepaid"
      : ota?.paymentCollectionType === "pay_at_hotel"
        ? "pay_at_hotel"
        : "hotel_collected";
  const recordedPaid = allocPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const advanceAmount =
    paymentCollectionType === "ota_prepaid"
      ? totalAmount
      : alloc.status === "checked_out"
        ? totalAmount
        : recordedPaid;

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
    guestPhone: ota?.guestPhone ?? "",
    guestEmail: ota?.guestEmail ?? "",
    source: alloc.source,
    channelName: alloc.channelName,
    paymentCollectionType,
    checkInDate: alloc.checkInDate,
    checkOutDate: alloc.checkOutDate,
    status: alloc.status,
    paymentMode: paymentCollectionType === "ota_prepaid" ? "ota_prepaid" : "pay_at_hotel",
    advanceAmount: advanceAmount.toFixed(2),
    totalPayable: totalAmount.toFixed(2),
    nightlyRate: nightlyRate.toFixed(2),
    roomTariff: totalAmount.toFixed(2),
    gstAmount: "0",
    adults: 1,
    children: 0,
    idProofType: "aadhaar",
    specialRequests: null,
    createdAt: alloc.createdAt,
    updatedAt: alloc.updatedAt,
  };
}
