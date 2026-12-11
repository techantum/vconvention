import { and, asc, desc, eq, inArray, ne, type SQL } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  hotels,
  miscellaneousCharges,
  roomInspectionsVerifications,
  rooms,
  serviceAssignments,
} from "@/lib/db/domain-schema";

export type ServiceManagerRecentInspection = {
  id: string;
  roomNumber: string;
  inspectionType: string;
  overallStatus: string;
  updatedAt: string;
};

export type ServiceManagerActivitySummary = {
  totalInspections: number;
  pendingInspections: number;
  completedInspections: number;
  flaggedIssues: number;
  exceptionsApproved: number;
  completionRate: number;
  roomsReady: number;
  roomsCleaning: number;
  roomsMaintenance: number;
  miscChargesCount: number;
  miscChargesTotal: number;
  lastActivityAt: string | null;
  recentInspections: ServiceManagerRecentInspection[];
};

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
  activitySummary: ServiceManagerActivitySummary;
  createdAt: string;
  updatedAt: string;
};

type SelectedRow = Omit<
  ServiceAssignmentRecord,
  "activeInspections" | "floorRoomCount" | "activitySummary" | "createdAt" | "updatedAt"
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

  const [hotelRooms, allInspections, hotelMiscCharges] = await Promise.all([
    db
      .select({
        hotelId: rooms.hotelId,
        floor: rooms.floor,
        status: rooms.status,
      })
      .from(rooms)
      .where(and(inArray(rooms.hotelId, hotelIds), eq(rooms.isActive, true))),
    db
      .select({
        id: roomInspectionsVerifications.id,
        hotelId: roomInspectionsVerifications.hotelId,
        roomNumber: roomInspectionsVerifications.roomNumber,
        inspectionType: roomInspectionsVerifications.inspectionType,
        inspectedByName: roomInspectionsVerifications.inspectedByName,
        overallStatus: roomInspectionsVerifications.overallStatus,
        exceptionApproved: roomInspectionsVerifications.exceptionApproved,
        updatedAt: roomInspectionsVerifications.updatedAt,
        roomFloor: rooms.floor,
      })
      .from(roomInspectionsVerifications)
      .leftJoin(rooms, eq(roomInspectionsVerifications.roomId, rooms.id))
      .where(inArray(roomInspectionsVerifications.hotelId, hotelIds))
      .orderBy(desc(roomInspectionsVerifications.updatedAt)),
    db
      .select({
        id: miscellaneousCharges.id,
        hotelId: miscellaneousCharges.hotelId,
        amount: miscellaneousCharges.amount,
        createdAt: miscellaneousCharges.createdAt,
        roomFloor: rooms.floor,
      })
      .from(miscellaneousCharges)
      .leftJoin(rooms, eq(miscellaneousCharges.roomId, rooms.id))
      .where(
        and(
          inArray(miscellaneousCharges.hotelId, hotelIds),
          ne(miscellaneousCharges.folioStatus, "Voided"),
        ),
      ),
  ]);

  return rows.map((row) => {
    const parsedFloors = parseAssignedFloors(row.floor);
    const managerKey = row.managerName.trim().toLowerCase();

    const matchesFloor = (floorLabel: string | null | undefined) =>
      parsedFloors.isAll ||
      (Boolean(floorLabel) && parsedFloors.keys.has(normalizeFloorKey(floorLabel!)));

    let floorRoomCount = 0;
    let roomsReady = 0;
    let roomsCleaning = 0;
    let roomsMaintenance = 0;
    for (const r of hotelRooms) {
      if (r.hotelId !== row.hotelId || !matchesFloor(r.floor)) continue;
      floorRoomCount += 1;
      if (r.status === "available") roomsReady += 1;
      else if (r.status === "cleaning") roomsCleaning += 1;
      else if (r.status === "maintenance") roomsMaintenance += 1;
    }

    let totalInspections = 0;
    let pendingInspections = 0;
    let completedInspections = 0;
    let flaggedIssues = 0;
    let exceptionsApproved = 0;
    let latestActivityMs = 0;
    const recentInspections: ServiceManagerRecentInspection[] = [];

    for (const insp of allInspections) {
      if (insp.hotelId !== row.hotelId) continue;
      const matchesManager =
        Boolean(insp.inspectedByName) &&
        insp.inspectedByName!.trim().toLowerCase() === managerKey;
      if (!matchesManager && !matchesFloor(insp.roomFloor)) continue;

      totalInspections += 1;
      const isCompleted =
        insp.overallStatus === "Approved" || insp.overallStatus === "Passed";
      if (isCompleted) {
        completedInspections += 1;
      } else {
        pendingInspections += 1;
      }
      if (insp.overallStatus === "Issues Flagged") {
        flaggedIssues += 1;
      }
      if (insp.exceptionApproved) {
        exceptionsApproved += 1;
      }

      const updatedMs = insp.updatedAt.getTime();
      if (updatedMs > latestActivityMs) {
        latestActivityMs = updatedMs;
      }

      if (recentInspections.length < 5) {
        recentInspections.push({
          id: insp.id,
          roomNumber: insp.roomNumber,
          inspectionType: insp.inspectionType,
          overallStatus: insp.overallStatus,
          updatedAt: insp.updatedAt.toISOString(),
        });
      }
    }

    let miscChargesCount = 0;
    let miscChargesTotal = 0;
    for (const charge of hotelMiscCharges) {
      if (charge.hotelId !== row.hotelId || !matchesFloor(charge.roomFloor)) continue;
      miscChargesCount += 1;
      miscChargesTotal += charge.amount ?? 0;
      const createdMs = charge.createdAt.getTime();
      if (createdMs > latestActivityMs) {
        latestActivityMs = createdMs;
      }
    }

    const completionRate =
      totalInspections > 0 ? Math.round((completedInspections / totalInspections) * 100) : 0;

    return {
      ...row,
      floorRoomCount,
      activeInspections: pendingInspections,
      activitySummary: {
        totalInspections,
        pendingInspections,
        completedInspections,
        flaggedIssues,
        exceptionsApproved,
        completionRate,
        roomsReady,
        roomsCleaning,
        roomsMaintenance,
        miscChargesCount,
        miscChargesTotal,
        lastActivityAt: latestActivityMs > 0 ? new Date(latestActivityMs).toISOString() : null,
        recentInspections,
      },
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
