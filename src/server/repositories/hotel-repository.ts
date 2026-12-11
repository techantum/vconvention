import { and, asc, eq, inArray, type SQL } from "drizzle-orm";
import { db, pool } from "@/lib/db/client";
import { hotels } from "@/lib/db/domain-schema";

export type HotelRecord = {
  id: string;
  name: string;
  code: string;
  email: string;
  phone: string | null;
  address: string | null;
  logoUrl: string | null;
  totalFloors: number | null;
  gstNumber: string | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  totalRooms?: number;
  status: "active" | "inactive";
  createdAt?: Date | string;
};

const hotelSelect = {
  id: hotels.id,
  name: hotels.name,
  code: hotels.code,
  email: hotels.email,
  phone: hotels.phone,
  address: hotels.address,
  logoUrl: hotels.logoUrl,
  totalFloors: hotels.totalFloors,
  gstNumber: hotels.gstNumber,
  checkInTime: hotels.checkInTime,
  checkOutTime: hotels.checkOutTime,
  status: hotels.status,
  createdAt: hotels.createdAt,
};

export async function listHotels(filter: { status?: "active" | "inactive"; ids?: string[] }) {
  if (filter.ids && filter.ids.length === 0) return [];

  const conditions: SQL[] = [];
  if (filter.status) conditions.push(eq(hotels.status, filter.status));
  if (filter.ids) conditions.push(inArray(hotels.id, filter.ids));

  const rows = await db
    .select(hotelSelect)
    .from(hotels)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(hotels.name));

  const roomCounts = new Map<string, number>();
  try {
    const { rows: countRows } = await pool.query<{ hotel_id: string; count: number }>(
      `SELECT hotel_id, COUNT(*)::int AS count FROM rooms GROUP BY hotel_id`,
    );
    for (const row of countRows) {
      roomCounts.set(row.hotel_id, row.count);
    }
  } catch {
    // Rooms table may not exist in all environments.
  }

  return rows.map((row) => ({
    ...row,
    totalRooms: roomCounts.get(row.id) ?? 0,
  }));
}

export async function findHotelById(id: string): Promise<HotelRecord | null> {
  const [row] = await db.select(hotelSelect).from(hotels).where(eq(hotels.id, id)).limit(1);
  return row ?? null;
}

export async function findHotelByCode(code: string): Promise<HotelRecord | null> {
  const [row] = await db.select(hotelSelect).from(hotels).where(eq(hotels.code, code)).limit(1);
  return row ?? null;
}

export async function listHotelCodes(): Promise<string[]> {
  const rows = await db.select({ code: hotels.code }).from(hotels);
  return rows.map((row) => row.code);
}

export async function createHotel(values: {
  name: string;
  code: string;
  email: string;
  phone: string | null;
  address: string | null;
  logoUrl: string | null;
  totalFloors: number | null;
  gstNumber: string | null;
  checkInTime: string | null;
  checkOutTime: string | null;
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
    logoUrl: string | null;
    totalFloors: number | null;
    gstNumber: string | null;
    checkInTime: string | null;
    checkOutTime: string | null;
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
