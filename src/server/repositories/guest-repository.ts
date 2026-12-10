import { and, desc, eq, ne, or } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { guests, roomCategories, walkInBookings } from "@/lib/db/domain-schema";
import type { DbOrTx } from "@/server/repositories/room-repository";

export type GuestInsert = typeof guests.$inferInsert;

export async function listAllGuests(executor: DbOrTx = db) {
  return executor.select().from(guests).orderBy(desc(guests.createdAt));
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
  excludeId?: string,
  executor: DbOrTx = db,
) {
  const matchCondition = email.trim()
    ? or(eq(guests.phone, phone), eq(guests.email, email))
    : eq(guests.phone, phone);
  const conditions = [matchCondition];
  if (excludeId) {
    conditions.push(ne(guests.id, excludeId));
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

export async function listGuestBookingActivity(executor: DbOrTx = db) {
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
    .orderBy(desc(walkInBookings.createdAt));
}
