import { and, asc, desc, eq, inArray, ne, sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { hotels, roomAssetsAmenities, roomCategories, rooms } from "@/lib/db/domain-schema";

export type RoomCategoryRecord = {
  id: string;
  hotelId: string;
  hotelName: string;
  name: string;
  code: string;
  roomAreaSqft: number;
  beddingConfiguration: string;
  baseRate: number;
  maxAdults: number;
  maxChildren: number;
  totalRooms: number;
  amenitiesCount: number;
  assetsCount: number;
  status: "active" | "inactive";
  createdAt: string;
  updatedAt: string;
};

type SelectedRow = {
  id: string;
  hotelId: string;
  hotelName: string;
  name: string;
  code: string;
  roomAreaSqft: number;
  beddingConfiguration: string;
  baseRate: string;
  maxAdults: number;
  maxChildren: number;
  totalRooms: number;
  amenitiesCount: number;
  status: "active" | "inactive";
  createdAt: Date;
  updatedAt: Date;
};

function mapRoomCategoryRow(
  row: SelectedRow,
  counts?: { amenitiesCount: number; assetsCount: number; totalRooms: number },
): RoomCategoryRecord {
  return {
    id: row.id,
    hotelId: row.hotelId,
    hotelName: row.hotelName,
    name: row.name,
    code: row.code,
    roomAreaSqft: row.roomAreaSqft,
    beddingConfiguration: row.beddingConfiguration,
    baseRate: Number(row.baseRate),
    maxAdults: row.maxAdults,
    maxChildren: row.maxChildren,
    totalRooms: counts ? counts.totalRooms : row.totalRooms,
    amenitiesCount: counts ? counts.amenitiesCount : row.amenitiesCount,
    assetsCount: counts ? counts.assetsCount : 0,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function computeChecklistCountsByCategory(
  rows: Array<{ id: string; hotelId: string; name: string }>,
): Promise<Map<string, { amenitiesCount: number; assetsCount: number; totalRooms: number }>> {
  const countsMap = new Map<
    string,
    { amenitiesCount: number; assetsCount: number; totalRooms: number }
  >();
  if (rows.length === 0) return countsMap;

  const categoryIds = rows.map((r) => r.id);
  const hotelIds = Array.from(new Set(rows.map((r) => r.hotelId)));

  const [items, inventoryRooms] = await Promise.all([
    db
      .select({
        hotelId: roomAssetsAmenities.hotelId,
        kind: roomAssetsAmenities.kind,
        roomCategories: roomAssetsAmenities.roomCategories,
      })
      .from(roomAssetsAmenities)
      .where(eq(roomAssetsAmenities.isActive, true)),
    db
      .select({
        hotelId: rooms.hotelId,
        categoryId: rooms.categoryId,
      })
      .from(rooms)
      .where(
        and(
          eq(rooms.isActive, true),
          inArray(rooms.hotelId, hotelIds),
          inArray(rooms.categoryId, categoryIds),
        ),
      ),
  ]);

  const roomCountByPair = new Map<string, number>();
  for (const r of inventoryRooms) {
    const key = `${r.hotelId}::${r.categoryId}`;
    roomCountByPair.set(key, (roomCountByPair.get(key) ?? 0) + 1);
  }

  for (const row of rows) {
    const targetName = row.name.trim().toLowerCase();
    const targetId = row.id.toLowerCase();
    let amenitiesCount = 0;
    let assetsCount = 0;

    for (const item of items) {
      if (item.hotelId && item.hotelId !== row.hotelId) continue;
      const linkedCats = Array.isArray(item.roomCategories) ? item.roomCategories : [];
      const matchesCategory = linkedCats.some((catLabel) => {
        const normalized = String(catLabel ?? "").trim().toLowerCase();
        return (
          normalized === targetName ||
          normalized === targetId ||
          normalized === "all categories"
        );
      });
      if (!matchesCategory) continue;

      if (String(item.kind ?? "").trim().toLowerCase() === "asset") {
        assetsCount += 1;
      } else {
        amenitiesCount += 1;
      }
    }

    countsMap.set(row.id, {
      amenitiesCount,
      assetsCount,
      totalRooms: roomCountByPair.get(`${row.hotelId}::${row.id}`) ?? 0,
    });
  }

  return countsMap;
}

const roomCategorySelection = {
  id: roomCategories.id,
  hotelId: roomCategories.hotelId,
  hotelName: hotels.name,
  name: roomCategories.name,
  code: roomCategories.code,
  roomAreaSqft: roomCategories.roomAreaSqft,
  beddingConfiguration: roomCategories.beddingConfiguration,
  baseRate: roomCategories.baseRate,
  maxAdults: roomCategories.maxAdults,
  maxChildren: roomCategories.maxChildren,
  totalRooms: roomCategories.totalRooms,
  amenitiesCount: roomCategories.amenitiesCount,
  status: roomCategories.status,
  createdAt: roomCategories.createdAt,
  updatedAt: roomCategories.updatedAt,
};

export async function listRoomCategories(filter: {
  hotelIds?: string[];
  status?: "active" | "inactive";
}): Promise<RoomCategoryRecord[]> {
  if (filter.hotelIds && filter.hotelIds.length === 0) return [];

  const conditions: SQL[] = [];
  if (filter.hotelIds) conditions.push(inArray(roomCategories.hotelId, filter.hotelIds));
  if (filter.status) conditions.push(eq(roomCategories.status, filter.status));

  const rows = await db
    .select(roomCategorySelection)
    .from(roomCategories)
    .innerJoin(hotels, eq(roomCategories.hotelId, hotels.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(roomCategories.createdAt), asc(roomCategories.name));

  const countsMap = await computeChecklistCountsByCategory(rows);
  return rows.map((row) => mapRoomCategoryRow(row, countsMap.get(row.id)));
}

export async function findRoomCategoryById(id: string): Promise<RoomCategoryRecord | null> {
  const [row] = await db
    .select(roomCategorySelection)
    .from(roomCategories)
    .innerJoin(hotels, eq(roomCategories.hotelId, hotels.id))
    .where(eq(roomCategories.id, id))
    .limit(1);

  if (!row) return null;
  const countsMap = await computeChecklistCountsByCategory([row]);
  return mapRoomCategoryRow(row, countsMap.get(row.id));
}

export async function findRoomCategoryByHotelAndCode(
  hotelId: string,
  code: string,
  excludeId?: string,
): Promise<{ id: string } | null> {
  const conditions: SQL[] = [
    eq(roomCategories.hotelId, hotelId),
    sql`lower(${roomCategories.code}) = lower(${code})`,
  ];
  if (excludeId) conditions.push(ne(roomCategories.id, excludeId));

  const [row] = await db
    .select({ id: roomCategories.id })
    .from(roomCategories)
    .where(and(...conditions))
    .limit(1);

  return row ?? null;
}

export async function findHotelById(hotelId: string) {
  const [row] = await db
    .select({ id: hotels.id, name: hotels.name, status: hotels.status })
    .from(hotels)
    .where(eq(hotels.id, hotelId))
    .limit(1);
  return row ?? null;
}

const returningColumns = {
  id: roomCategories.id,
  hotelId: roomCategories.hotelId,
  name: roomCategories.name,
  code: roomCategories.code,
  roomAreaSqft: roomCategories.roomAreaSqft,
  beddingConfiguration: roomCategories.beddingConfiguration,
  baseRate: roomCategories.baseRate,
  maxAdults: roomCategories.maxAdults,
  maxChildren: roomCategories.maxChildren,
  totalRooms: roomCategories.totalRooms,
  amenitiesCount: roomCategories.amenitiesCount,
  status: roomCategories.status,
  createdAt: roomCategories.createdAt,
  updatedAt: roomCategories.updatedAt,
};

export async function insertRoomCategory(
  input: {
    hotelId: string;
    name: string;
    code: string;
    roomAreaSqft: number;
    beddingConfiguration: string;
    baseRate: number;
    maxAdults: number;
    maxChildren: number;
    status: "active" | "inactive";
  },
  hotelName: string,
): Promise<RoomCategoryRecord> {
  const [created] = await db
    .insert(roomCategories)
    .values({
      hotelId: input.hotelId,
      name: input.name,
      code: input.code,
      roomAreaSqft: input.roomAreaSqft,
      beddingConfiguration: input.beddingConfiguration,
      baseRate: input.baseRate.toFixed(2),
      maxAdults: input.maxAdults,
      maxChildren: input.maxChildren,
      status: input.status,
    })
    .returning(returningColumns);

  if (!created) throw new Error("Room category could not be loaded after creation.");
  const countsMap = await computeChecklistCountsByCategory([created]);
  return mapRoomCategoryRow({ ...created, hotelName }, countsMap.get(created.id));
}

export async function updateRoomCategoryById(
  id: string,
  input: {
    hotelId: string;
    name: string;
    code: string;
    roomAreaSqft: number;
    beddingConfiguration: string;
    baseRate: number;
    maxAdults: number;
    maxChildren: number;
    status: "active" | "inactive";
  },
  hotelName: string,
): Promise<RoomCategoryRecord | null> {
  const [updated] = await db
    .update(roomCategories)
    .set({
      hotelId: input.hotelId,
      name: input.name,
      code: input.code,
      roomAreaSqft: input.roomAreaSqft,
      beddingConfiguration: input.beddingConfiguration,
      baseRate: input.baseRate.toFixed(2),
      maxAdults: input.maxAdults,
      maxChildren: input.maxChildren,
      status: input.status,
      updatedAt: new Date(),
    })
    .where(eq(roomCategories.id, id))
    .returning(returningColumns);

  if (!updated) return null;
  const countsMap = await computeChecklistCountsByCategory([updated]);
  return mapRoomCategoryRow({ ...updated, hotelName }, countsMap.get(updated.id));
}

export async function updateRoomCategoryStatusById(
  id: string,
  status: "active" | "inactive",
  hotelName: string,
): Promise<RoomCategoryRecord | null> {
  const [updated] = await db
    .update(roomCategories)
    .set({
      status,
      updatedAt: new Date(),
    })
    .where(eq(roomCategories.id, id))
    .returning(returningColumns);

  if (!updated) return null;
  const countsMap = await computeChecklistCountsByCategory([updated]);
  return mapRoomCategoryRow({ ...updated, hotelName }, countsMap.get(updated.id));
}
