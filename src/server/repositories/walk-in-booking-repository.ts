import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { walkInBookings } from "@/lib/db/domain-schema";
import type { DbOrTx } from "@/server/repositories/room-repository";

export type WalkInBookingInsert = typeof walkInBookings.$inferInsert;

export async function insertWalkInBooking(
  values: WalkInBookingInsert,
  executor: DbOrTx = db,
) {
  const [created] = await executor
    .insert(walkInBookings)
    .values(values)
    .returning();
  return created;
}

export async function listRecentWalkInBookingsForHotel(hotelId: string, limit = 20) {
  return db
    .select()
    .from(walkInBookings)
    .where(eq(walkInBookings.hotelId, hotelId))
    .orderBy(desc(walkInBookings.createdAt))
    .limit(limit);
}
