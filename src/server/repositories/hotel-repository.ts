import { and, asc, eq, inArray, type SQL } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { hotels } from "@/lib/db/domain-schema";

export type HotelRecord = {
  id: string;
  name: string;
  code: string;
  email: string;
  phone: string | null;
  address: string | null;
  status: "active" | "inactive";
};

const hotelSelect = {
  id: hotels.id,
  name: hotels.name,
  code: hotels.code,
  email: hotels.email,
  phone: hotels.phone,
  address: hotels.address,
  status: hotels.status,
};

export async function listHotels(filter: { status?: "active" | "inactive"; ids?: string[] }) {
  if (filter.ids && filter.ids.length === 0) return [];

  const conditions: SQL[] = [];
  if (filter.status) conditions.push(eq(hotels.status, filter.status));
  if (filter.ids) conditions.push(inArray(hotels.id, filter.ids));

  return db
    .select(hotelSelect)
    .from(hotels)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(hotels.name));
}

export async function findHotelById(id: string): Promise<HotelRecord | null> {
  const [row] = await db.select(hotelSelect).from(hotels).where(eq(hotels.id, id)).limit(1);
  return row ?? null;
}

export async function findHotelByCode(code: string): Promise<HotelRecord | null> {
  const [row] = await db.select(hotelSelect).from(hotels).where(eq(hotels.code, code)).limit(1);
  return row ?? null;
}

export async function createHotel(values: {
  name: string;
  code: string;
  email: string;
  phone: string | null;
  address: string | null;
  status: "active" | "inactive";
}): Promise<HotelRecord> {
  const [row] = await db.insert(hotels).values(values).returning(hotelSelect);
  return row;
}

export async function updateHotel(
  id: string,
  values: Partial<{
    name: string;
    code: string;
    email: string;
    phone: string | null;
    address: string | null;
    status: "active" | "inactive";
  }>,
): Promise<HotelRecord | null> {
  const [row] = await db
    .update(hotels)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(hotels.id, id))
    .returning(hotelSelect);
  return row ?? null;
}
