import { and, desc, eq, isNull, ne } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { otaReservations, roomCategories } from "@/lib/db/domain-schema";
import { addDaysIso, staysOverlap } from "@/lib/rooms/rules";

export type LiveOtaHold = {
  id: string;
  hotelId: string;
  roomCategoryId: string | null;
  roomCategoryName: string | null;
  channelName: string;
  externalBookingId: string;
  hotelBookingId: string | null;
  guestName: string;
  checkInDate: string;
  checkOutDate: string;
  bookingStatus: "new" | "modified" | "cancelled";
  createdAt: string;
};

type HotelCacheEntry = {
  version: number;
  fetchedAt: number;
  holds: LiveOtaHold[];
};

const CACHE_TTL_MS = 5_000;
const hotelVersions = new Map<string, number>();
const hotelCache = new Map<string, HotelCacheEntry>();
const inflightQueries = new Map<string, Promise<LiveOtaHold[]>>();

/**
 * Call whenever an OTA reservation is ingested, pulled, modified, cancelled, or assigned a room
 * so 1-second front-desk pollers see the change immediately without waiting for cache TTL.
 */
export function invalidateOtaLiveHoldsCache(hotelId: string): void {
  const nextVersion = (hotelVersions.get(hotelId) ?? 0) + 1;
  hotelVersions.set(hotelId, nextVersion);
  hotelCache.delete(hotelId);
}

export async function getLiveOtaHoldsForHotel(hotelId: string): Promise<{
  holds: LiveOtaHold[];
  version: number;
  checkedAt: string;
}> {
  const currentVersion = hotelVersions.get(hotelId) ?? 0;
  const cached = hotelCache.get(hotelId);
  const now = Date.now();

  if (cached && cached.version === currentVersion && now - cached.fetchedAt < CACHE_TTL_MS) {
    return {
      holds: cached.holds,
      version: currentVersion,
      checkedAt: new Date(now).toISOString(),
    };
  }

  let pending = inflightQueries.get(hotelId);
  if (!pending) {
    pending = db
      .select({
        id: otaReservations.id,
        hotelId: otaReservations.hotelId,
        roomCategoryId: otaReservations.roomCategoryId,
        roomCategoryName: roomCategories.name,
        channelName: otaReservations.channelName,
        externalBookingId: otaReservations.externalBookingId,
        hotelBookingId: otaReservations.hotelBookingId,
        guestName: otaReservations.guestName,
        checkInDate: otaReservations.checkInDate,
        checkOutDate: otaReservations.checkOutDate,
        bookingStatus: otaReservations.bookingStatus,
        createdAt: otaReservations.createdAt,
      })
      .from(otaReservations)
      .leftJoin(roomCategories, eq(otaReservations.roomCategoryId, roomCategories.id))
      .where(
        and(
          eq(otaReservations.hotelId, hotelId),
          isNull(otaReservations.allocationId),
          ne(otaReservations.bookingStatus, "cancelled"),
        ),
      )
      .orderBy(desc(otaReservations.createdAt))
      .limit(50)
      .then((rows) =>
        rows.map((r) => ({
          ...r,
          createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
        })),
      )
      .finally(() => {
        inflightQueries.delete(hotelId);
      });

    inflightQueries.set(hotelId, pending);
  }

  const holds = await pending;
  const latestVersion = hotelVersions.get(hotelId) ?? 0;
  hotelCache.set(hotelId, {
    version: latestVersion,
    fetchedAt: Date.now(),
    holds,
  });

  return {
    holds,
    version: latestVersion,
    checkedAt: new Date().toISOString(),
  };
}

export function computePeakOtaHoldsForRange(
  holds: readonly LiveOtaHold[],
  categoryId: string,
  checkInDate: string,
  checkOutDate: string,
): { overlapping: LiveOtaHold[]; peakNightlyHolds: number } {
  const overlapping = holds.filter(
    (h) =>
      h.roomCategoryId === categoryId &&
      staysOverlap(h.checkInDate, h.checkOutDate, checkInDate, checkOutDate),
  );
  if (overlapping.length === 0) {
    return { overlapping: [], peakNightlyHolds: 0 };
  }

  let peak = 0;
  let cursor = checkInDate;
  let guard = 0;
  while (cursor < checkOutDate && guard < 90) {
    const nextDate = addDaysIso(cursor, 1);
    const count = overlapping.filter((h) =>
      staysOverlap(h.checkInDate, h.checkOutDate, cursor, nextDate),
    ).length;
    if (count > peak) peak = count;
    cursor = nextDate;
    guard += 1;
  }

  return { overlapping, peakNightlyHolds: peak };
}
