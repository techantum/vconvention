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

export async function listHotels(filter: { status?: "active" | "inactive"; ids?: string[] }) {
  if (filter.ids && filter.ids.length === 0) return [];

  const conditions: SQL[] = [];
  if (filter.status) conditions.push(eq(hotels.status, filter.status));
  if (filter.ids) conditions.push(inArray(hotels.id, filter.ids));

  return db
    .select({
      id: hotels.id,
      name: hotels.name,
      code: hotels.code,
      email: hotels.email,
      phone: hotels.phone,
      address: hotels.address,
      status: hotels.status,
    })
    .from(hotels)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(hotels.name));
}
