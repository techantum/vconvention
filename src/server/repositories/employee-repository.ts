import { and, asc, desc, eq, inArray, type SQL } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { employees, hotels } from "@/lib/db/domain-schema";

export type EmployeeRecord = {
  id: string;
  hotelId: string;
  hotelName: string;
  name: string;
  role: string;
  floor: string;
  rooms: string | null;
  shift: string;
  phone: string | null;
  email: string | null;
  status: "active" | "inactive";
  createdAt: string;
  updatedAt: string;
};

const employeeSelection = {
  id: employees.id,
  hotelId: employees.hotelId,
  hotelName: hotels.name,
  name: employees.name,
  role: employees.role,
  floor: employees.floor,
  rooms: employees.rooms,
  shift: employees.shift,
  phone: employees.phone,
  email: employees.email,
  status: employees.status,
  createdAt: employees.createdAt,
  updatedAt: employees.updatedAt,
};

function toEmployeeRecord(row: {
  id: string;
  hotelId: string;
  hotelName: string;
  name: string;
  role: string;
  floor: string;
  rooms: string | null;
  shift: string;
  phone: string | null;
  email: string | null;
  status: "active" | "inactive";
  createdAt: Date;
  updatedAt: Date;
}): EmployeeRecord {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listEmployees(filter: {
  hotelIds?: string[];
  hotelId?: string;
}): Promise<EmployeeRecord[]> {
  if (filter.hotelIds && filter.hotelIds.length === 0) return [];

  const conditions: SQL[] = [];
  if (filter.hotelIds) conditions.push(inArray(employees.hotelId, filter.hotelIds));
  if (filter.hotelId) conditions.push(eq(employees.hotelId, filter.hotelId));

  const rows = await db
    .select(employeeSelection)
    .from(employees)
    .innerJoin(hotels, eq(employees.hotelId, hotels.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(employees.createdAt), asc(employees.name));

  return rows.map(toEmployeeRecord);
}

export async function findEmployeeById(id: string): Promise<EmployeeRecord | null> {
  const [row] = await db
    .select(employeeSelection)
    .from(employees)
    .innerJoin(hotels, eq(employees.hotelId, hotels.id))
    .where(eq(employees.id, id))
    .limit(1);

  return row ? toEmployeeRecord(row) : null;
}

export async function insertEmployee(
  input: {
    hotelId: string;
    name: string;
    role: string;
    floor: string;
    rooms: string | null;
    shift: string;
    phone: string | null;
    email: string | null;
    status: "active" | "inactive";
  },
  createdBy: string,
): Promise<string> {
  const [created] = await db
    .insert(employees)
    .values({ ...input, createdBy })
    .returning({ id: employees.id });

  if (!created) throw new Error("Employee could not be created.");
  return created.id;
}

export async function updateEmployeeById(
  id: string,
  input: {
    hotelId: string;
    name: string;
    role: string;
    floor: string;
    rooms: string | null;
    shift: string;
    phone: string | null;
    email: string | null;
    status: "active" | "inactive";
  },
): Promise<boolean> {
  const updated = await db
    .update(employees)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(employees.id, id))
    .returning({ id: employees.id });

  return updated.length > 0;
}

export async function updateEmployeeStatusById(
  id: string,
  status: "active" | "inactive",
): Promise<boolean> {
  const updated = await db
    .update(employees)
    .set({ status, updatedAt: new Date() })
    .where(eq(employees.id, id))
    .returning({ id: employees.id });

  return updated.length > 0;
}

export async function deleteEmployeeById(id: string): Promise<boolean> {
  const deleted = await db
    .delete(employees)
    .where(eq(employees.id, id))
    .returning({ id: employees.id });

  return deleted.length > 0;
}
