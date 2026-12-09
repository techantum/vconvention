import { and, asc, desc, eq, inArray, notInArray, type SQL } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  hotels,
  roomInspectionsVerifications,
  rooms,
  serviceAssignments,
} from "@/lib/db/domain-schema";

export type ServiceAssignmentRecord = {
  id: string;
  hotelId: string;
  hotelName: string;
  managerName: string;
  role: string;
  floor: string;
  floorRoomCount: number;
  shift: "morning" | "evening" | "night";
  escalationContact: string | null;
  onDuty: boolean;
  activeInspections: number;
  createdAt: string;
  updatedAt: string;
};

type SelectedRow = Omit<
  ServiceAssignmentRecord,
  "activeInspections" | "floorRoomCount" | "createdAt" | "updatedAt"
> & {
  createdAt: Date;
  updatedAt: Date;
};

function normalizeFloorKey(floorLabel: string): string {
  const base = floorLabel.split(/[•·]/)[0]?.replace(/\(\d+\s*rooms?\)/i, "").trim() ?? "";
  return base.toLowerCase();
}

function parseAssignedFloors(floorValue: string): { isAll: boolean; keys: Set<string> } {
  const trimmed = floorValue.trim();
  if (trimmed.toLowerCase() === "all floors") {
    return { isAll: true, keys: new Set() };
  }
  const parts = trimmed
    .split(",")
    .map((part) => normalizeFloorKey(part))
    .filter(Boolean);
  return { isAll: false, keys: new Set(parts) };
}

const serviceAssignmentSelection = {
  id: serviceAssignments.id,
  hotelId: serviceAssignments.hotelId,
  hotelName: hotels.name,
  managerName: serviceAssignments.managerName,
  role: serviceAssignments.role,
  floor: serviceAssignments.floor,
  shift: serviceAssignments.shift,
  escalationContact: serviceAssignments.escalationContact,
  onDuty: serviceAssignments.onDuty,
  createdAt: serviceAssignments.createdAt,
  updatedAt: serviceAssignments.updatedAt,
};

async function enrichServiceAssignments(rows: SelectedRow[]): Promise<ServiceAssignmentRecord[]> {
  if (rows.length === 0) return [];

  const hotelIds = Array.from(new Set(rows.map((r) => r.hotelId)));

  const [hotelRooms, pendingInspections] = await Promise.all([
    db
      .select({
        hotelId: rooms.hotelId,
        floor: rooms.floor,
      })
      .from(rooms)
      .where(and(inArray(rooms.hotelId, hotelIds), eq(rooms.isActive, true))),
    db
      .select({
        id: roomInspectionsVerifications.id,
        hotelId: roomInspectionsVerifications.hotelId,
        inspectedByName: roomInspectionsVerifications.inspectedByName,
        roomFloor: rooms.floor,
      })
      .from(roomInspectionsVerifications)
      .leftJoin(rooms, eq(roomInspectionsVerifications.roomId, rooms.id))
      .where(
        and(
          inArray(roomInspectionsVerifications.hotelId, hotelIds),
          notInArray(roomInspectionsVerifications.overallStatus, ["Approved", "Passed"]),
        ),
      ),
  ]);

  const roomCountByHotel = new Map<string, number>();
  const roomCountByHotelFloor = new Map<string, number>();
  for (const r of hotelRooms) {
    roomCountByHotel.set(r.hotelId, (roomCountByHotel.get(r.hotelId) ?? 0) + 1);
    const key = `${r.hotelId}::${normalizeFloorKey(r.floor)}`;
    roomCountByHotelFloor.set(key, (roomCountByHotelFloor.get(key) ?? 0) + 1);
  }

  return rows.map((row) => {
    const parsedFloors = parseAssignedFloors(row.floor);
    const managerKey = row.managerName.trim().toLowerCase();

    let floorRoomCount = 0;
    if (parsedFloors.isAll) {
      floorRoomCount = roomCountByHotel.get(row.hotelId) ?? 0;
    } else {
      for (const fk of parsedFloors.keys) {
        floorRoomCount += roomCountByHotelFloor.get(`${row.hotelId}::${fk}`) ?? 0;
      }
    }

    let activeInspections = 0;
    for (const insp of pendingInspections) {
      if (insp.hotelId !== row.hotelId) continue;
      const matchesManager =
        Boolean(insp.inspectedByName) &&
        insp.inspectedByName!.trim().toLowerCase() === managerKey;
      const matchesFloor =
        parsedFloors.isAll ||
        (Boolean(insp.roomFloor) && parsedFloors.keys.has(normalizeFloorKey(insp.roomFloor!)));
      if (matchesManager || matchesFloor) {
        activeInspections += 1;
      }
    }

    return {
      ...row,
      floorRoomCount,
      activeInspections,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  });
}

export async function listServiceAssignments(filter: {
  hotelIds?: string[];
  hotelId?: string;
}): Promise<ServiceAssignmentRecord[]> {
  if (filter.hotelIds && filter.hotelIds.length === 0) return [];

  const conditions: SQL[] = [];
  if (filter.hotelIds) conditions.push(inArray(serviceAssignments.hotelId, filter.hotelIds));
  if (filter.hotelId) conditions.push(eq(serviceAssignments.hotelId, filter.hotelId));

  const rows = await db
    .select(serviceAssignmentSelection)
    .from(serviceAssignments)
    .innerJoin(hotels, eq(serviceAssignments.hotelId, hotels.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(serviceAssignments.createdAt), asc(serviceAssignments.managerName));

  return enrichServiceAssignments(rows);
}

export async function findServiceAssignmentById(
  id: string,
): Promise<ServiceAssignmentRecord | null> {
  const [row] = await db
    .select(serviceAssignmentSelection)
    .from(serviceAssignments)
    .innerJoin(hotels, eq(serviceAssignments.hotelId, hotels.id))
    .where(eq(serviceAssignments.id, id))
    .limit(1);

  if (!row) return null;
  const [enriched] = await enrichServiceAssignments([row]);
  return enriched ?? null;
}

export async function insertServiceAssignment(
  input: {
    hotelId: string;
    managerName: string;
    role: string;
    floor: string;
    shift: "morning" | "evening" | "night";
    escalationContact: string | null;
    onDuty: boolean;
  },
  createdBy: string,
): Promise<string> {
  const [created] = await db
    .insert(serviceAssignments)
    .values({ ...input, createdBy })
    .returning({ id: serviceAssignments.id });

  if (!created) throw new Error("Service assignment could not be created.");
  return created.id;
}

export async function updateServiceAssignmentById(
  id: string,
  input: {
    hotelId: string;
    managerName: string;
    role: string;
    floor: string;
    shift: "morning" | "evening" | "night";
    escalationContact: string | null;
    onDuty: boolean;
  },
): Promise<boolean> {
  const updated = await db
    .update(serviceAssignments)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(serviceAssignments.id, id))
    .returning({ id: serviceAssignments.id });

  return updated.length > 0;
}

export async function updateServiceAssignmentDutyById(
  id: string,
  onDuty: boolean,
): Promise<boolean> {
  const updated = await db
    .update(serviceAssignments)
    .set({ onDuty, updatedAt: new Date() })
    .where(eq(serviceAssignments.id, id))
    .returning({ id: serviceAssignments.id });

  return updated.length > 0;
}
