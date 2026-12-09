import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  otaReservations,
  roomAllocations,
  roomBlocks,
  rooms,
} from "@/lib/db/domain-schema";
import {
  addDaysIso,
  computeRoomAvailabilityState,
  staysOverlap,
  todayIsoDate,
} from "@/lib/rooms/rules";
import { AppError } from "@/lib/utils/api";

type DbClient = Pick<typeof db, "select">;

/**
 * Prevents category-level overbooking when unassigned OTA reservations exist.
 * Checks night-by-night across [checkInDate, checkOutDate):
 *   freePhysicalRoomsInCategory (excluding the target room we are about to occupy)
 *   must be >= unassignedOtaHoldsInCategory on every night.
 *
 * Equivalently, before occupying `targetRoomId`, the category must have strictly
 * more free physical rooms than unassigned OTA holds on every night of the stay.
 */
export async function assertCategoryCapacityForNewBooking(
  client: DbClient,
  params: {
    hotelId: string;
    categoryId: string;
    checkInDate: string;
    checkOutDate: string;
    excludeAllocationId?: string | null;
    excludeOtaReservationId?: string | null;
  },
): Promise<void> {
  const otaConditions = [
    eq(otaReservations.hotelId, params.hotelId),
    eq(otaReservations.roomCategoryId, params.categoryId),
    isNull(otaReservations.allocationId),
    ne(otaReservations.bookingStatus, "cancelled"),
  ];
  if (params.excludeOtaReservationId) {
    otaConditions.push(ne(otaReservations.id, params.excludeOtaReservationId));
  }

  const unassignedOta = await client
    .select({
      id: otaReservations.id,
      checkInDate: otaReservations.checkInDate,
      checkOutDate: otaReservations.checkOutDate,
    })
    .from(otaReservations)
    .where(and(...otaConditions));

  const relevantOta = unassignedOta.filter((res) =>
    staysOverlap(res.checkInDate, res.checkOutDate, params.checkInDate, params.checkOutDate),
  );
  // Fast path: no unassigned OTA holds overlap this category & stay window
  if (relevantOta.length === 0) return;

  const allocConditions = [
    eq(roomAllocations.hotelId, params.hotelId),
    eq(roomAllocations.categoryId, params.categoryId),
    inArray(roomAllocations.status, ["confirmed", "checked_in"]),
  ];
  if (params.excludeAllocationId) {
    allocConditions.push(ne(roomAllocations.id, params.excludeAllocationId));
  }

  const [categoryRooms, activeBlocks, activeAllocations] = await Promise.all([
    client
      .select({
        id: rooms.id,
        status: rooms.status,
        isActive: rooms.isActive,
      })
      .from(rooms)
      .where(and(eq(rooms.hotelId, params.hotelId), eq(rooms.categoryId, params.categoryId))),
    client
      .select({
        roomId: roomBlocks.roomId,
        startDate: roomBlocks.startDate,
        endDate: roomBlocks.endDate,
        status: roomBlocks.status,
      })
      .from(roomBlocks)
      .where(and(eq(roomBlocks.hotelId, params.hotelId), eq(roomBlocks.status, "active"))),
    client
      .select({
        roomId: roomAllocations.roomId,
        checkInDate: roomAllocations.checkInDate,
        checkOutDate: roomAllocations.checkOutDate,
        status: roomAllocations.status,
      })
      .from(roomAllocations)
      .where(and(...allocConditions)),
  ]);

  const today = todayIsoDate();
  let cursor = params.checkInDate;
  let guard = 0;

  while (cursor < params.checkOutDate && guard < 90) {
    const nextDate = addDaysIso(cursor, 1);

    const otaHoldsForNight = relevantOta.filter((res) =>
      staysOverlap(res.checkInDate, res.checkOutDate, cursor, nextDate),
    ).length;

    if (otaHoldsForNight > 0) {
      let freeRoomsForNight = 0;
      for (const room of categoryRooms) {
        const state = computeRoomAvailabilityState(
          room,
          cursor,
          nextDate,
          activeAllocations,
          activeBlocks,
          today,
        );
        if (state === "available") freeRoomsForNight += 1;
      }

      // Need at least 1 room left AFTER reserving slots for unassigned OTA bookings
      if (freeRoomsForNight <= otaHoldsForNight) {
        throw new AppError(
          409,
          "CATEGORY_OTA_HOLD_CONFLICT",
          `Cannot book this category on ${cursor}: ${otaHoldsForNight} unassigned OTA reservation(s) already hold the remaining room capacity. Assign or cancel the pending OTA reservation first.`,
        );
      }
    }

    cursor = nextDate;
    guard += 1;
  }
}
