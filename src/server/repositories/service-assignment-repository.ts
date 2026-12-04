import { and, asc, desc, eq, inArray, type SQL } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { hotels, serviceAssignments } from "@/lib/db/domain-schema";

export type ServiceAssignmentRecord = {
  id: string;
  hotelId: string;
  hotelName: string;
  managerName: string;
  role: string;
  floor: string;
  shift: "morning" | "evening" | "night";
  escalationContact: string | null;
  onDuty: boolean;
  activeInspections: null;
  createdAt: string;
  updatedAt: string;
};

type SelectedRow = Omit<
  ServiceAssignmentRecord,
  "activeInspections" | "createdAt" | "updatedAt"
> & {
  createdAt: Date;
  updatedAt: Date;
};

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

function mapServiceAssignment(row: SelectedRow): ServiceAssignmentRecord {
  return {
    ...row,
    activeInspections: null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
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

  return rows.map(mapServiceAssignment);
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

  return row ? mapServiceAssignment(row) : null;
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
