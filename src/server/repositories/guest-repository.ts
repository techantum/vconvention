import { and, desc, eq, inArray, isNull, ne, or, type SQL } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { guests, roomCategories, walkInBookings } from "@/lib/db/domain-schema";
import { phoneLookupVariants } from "@/lib/utils/phone";
import type { DbOrTx } from "@/server/repositories/room-repository";

export type GuestInsert = typeof guests.$inferInsert;

export async function listAllGuests(
  filter?: { hotelIds?: string[]; hotelId?: string },
  executor: DbOrTx = db,
) {
  if (filter?.hotelIds && filter.hotelIds.length === 0) return [];

  const conditions: SQL[] = [];
  if (filter?.hotelId) {
    conditions.push(eq(guests.hotelId, filter.hotelId));
  } else if (filter?.hotelIds) {
    conditions.push(inArray(guests.hotelId, filter.hotelIds));
  }

  return executor
    .select()
    .from(guests)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(guests.createdAt));
}

export async function findGuestById(guestId: string, executor: DbOrTx = db) {
  const [row] = await executor
    .select()
    .from(guests)
    .where(eq(guests.id, guestId))
    .limit(1);
  return row ?? null;
}

export async function findGuestConflict(
  phone: string,
  email: string,
  options?: { hotelId?: string | null; excludeId?: string },
  executor: DbOrTx = db,
) {
  const phoneVariants = phoneLookupVariants(phone);
  const phoneMatch =
    phoneVariants.length > 1
      ? inArray(guests.phone, phoneVariants)
      : eq(guests.phone, phoneVariants[0] ?? phone);
  const matchCondition = email.trim()
    ? or(phoneMatch, eq(guests.email, email))
    : phoneMatch;
  const conditions: SQL[] = [matchCondition!];

  if (options?.hotelId) {
    conditions.push(eq(guests.hotelId, options.hotelId));
  } else if (options?.hotelId === null) {
    conditions.push(isNull(guests.hotelId));
  }

  if (options?.excludeId) {
    conditions.push(ne(guests.id, options.excludeId));
  }

  const [row] = await executor
    .select({
      id: guests.id,
      phone: guests.phone,
      email: guests.email,
    })
    .from(guests)
    .where(and(...conditions))
    .limit(1);
  return row ?? null;
}

export async function insertGuest(values: GuestInsert, executor: DbOrTx = db) {
  const [created] = await executor.insert(guests).values(values).returning();
  return created;
}

export async function insertGuests(values: GuestInsert[], executor: DbOrTx = db) {
  if (values.length === 0) return [];
  return executor.insert(guests).values(values).returning();
}

export async function updateGuestById(
  guestId: string,
  values: Partial<GuestInsert>,
  executor: DbOrTx = db,
) {
  const [updated] = await executor
    .update(guests)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(guests.id, guestId))
    .returning();
  return updated ?? null;
}

export async function listGuestBookingActivity(
  filter?: { hotelIds?: string[]; hotelId?: string },
  executor: DbOrTx = db,
) {
  if (filter?.hotelIds && filter.hotelIds.length === 0) return [];

  const conditions: SQL[] = [];
  if (filter?.hotelId) {
    conditions.push(eq(walkInBookings.hotelId, filter.hotelId));
  } else if (filter?.hotelIds) {
    conditions.push(inArray(walkInBookings.hotelId, filter.hotelIds));
  }

  return executor
    .select({
      hotelId: walkInBookings.hotelId,
      guestName: walkInBookings.guestName,
      guestPhone: walkInBookings.guestPhone,
      guestEmail: walkInBookings.guestEmail,
      idProofType: walkInBookings.idProofType,
      bookingStatus: walkInBookings.bookingStatus,
      checkInDate: walkInBookings.checkInDate,
      checkOutDate: walkInBookings.checkOutDate,
      categoryName: roomCategories.name,
      createdAt: walkInBookings.createdAt,
    })
    .from(walkInBookings)
    .leftJoin(roomCategories, eq(walkInBookings.categoryId, roomCategories.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(walkInBookings.createdAt));
}
