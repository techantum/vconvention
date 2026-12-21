import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { hotels } from "@/lib/db/domain-schema";
import {
  hasPermission,
  hotelIdsForPermission,
  type AccessContext,
} from "@/lib/permissions/access";
import { AppError } from "@/lib/utils/api";
import type { EmployeePayloadInput, EmployeeQueryInput } from "@/lib/validations/employees";
import {
  deleteEmployeeById,
  findEmployeeById,
  insertEmployee,
  listEmployees,
  updateEmployeeById,
  updateEmployeeStatusById,
} from "@/server/repositories/employee-repository";
import { loadAccessContext } from "@/server/services/access-service";
import { writeAuditLog } from "@/server/services/audit-service";

async function requireActiveAccess(userId: string): Promise<AccessContext> {
  const access = await loadAccessContext(userId);
  if (!access) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  }
  if (access.accountStatus !== "active") {
    throw new AppError(403, "ACCOUNT_INACTIVE", "This account cannot manage employees.");
  }
  return access;
}

function assertHotelPermission(
  access: AccessContext,
  action: "view" | "create" | "update" | "delete",
  hotelId: string,
) {
  if (!hasPermission(access, `employee_management.${action}`, hotelId)) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "You do not have permission to manage employees for this organisation.",
    );
  }
}

async function assertActiveHotel(hotelId: string) {
  const [hotel] = await db
    .select({ id: hotels.id, status: hotels.status })
    .from(hotels)
    .where(eq(hotels.id, hotelId))
    .limit(1);
  if (!hotel || hotel.status !== "active") {
    throw new AppError(400, "INVALID_ORGANISATION", "Choose an active hotel / organisation.");
  }
}

export async function listAuthorizedEmployees(userId: string, query: EmployeeQueryInput) {
  const access = await requireActiveAccess(userId);
  const scope = hotelIdsForPermission(access, "employee_management.view");

  if (query.hotelId) {
    assertHotelPermission(access, "view", query.hotelId);
  }

  return listEmployees({
    hotelIds: scope === "all" ? undefined : scope,
    hotelId: query.hotelId,
  });
}

export async function getAuthorizedEmployee(userId: string, id: string) {
  const [access, employee] = await Promise.all([
    requireActiveAccess(userId),
    findEmployeeById(id),
  ]);
  if (!employee) {
    throw new AppError(404, "NOT_FOUND", "Employee not found.");
  }
  assertHotelPermission(access, "view", employee.hotelId);
  return employee;
}

export async function createAuthorizedEmployee(userId: string, input: EmployeePayloadInput) {
  const access = await requireActiveAccess(userId);
  assertHotelPermission(access, "create", input.hotelId);
  await assertActiveHotel(input.hotelId);

  const id = await insertEmployee(input, userId);
  const created = await findEmployeeById(id);
  if (!created) throw new Error("Created employee could not be loaded.");

  await writeAuditLog({
    userId,
    hotelId: created.hotelId,
    action: "employee.created",
    entityType: "employee",
    entityId: created.id,
    metadata: {
      name: created.name,
      role: created.role,
      floor: created.floor,
      rooms: created.rooms,
      shift: created.shift,
      status: created.status,
    },
  });

  return created;
}

export async function updateAuthorizedEmployee(
  userId: string,
  id: string,
  input: EmployeePayloadInput,
) {
  const [access, existing] = await Promise.all([
    requireActiveAccess(userId),
    findEmployeeById(id),
  ]);
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Employee not found.");
  }

  assertHotelPermission(access, "update", existing.hotelId);
  assertHotelPermission(access, "update", input.hotelId);
  await assertActiveHotel(input.hotelId);

  const updated = await updateEmployeeById(id, input);
  if (!updated) {
    throw new AppError(404, "NOT_FOUND", "Employee not found.");
  }

  const employee = await findEmployeeById(id);
  if (!employee) throw new Error("Updated employee could not be loaded.");

  await writeAuditLog({
    userId,
    hotelId: employee.hotelId,
    action: "employee.updated",
    entityType: "employee",
    entityId: employee.id,
    metadata: {
      name: employee.name,
      role: employee.role,
      floor: employee.floor,
      rooms: employee.rooms,
      shift: employee.shift,
      status: employee.status,
    },
  });

  return employee;
}

export async function setAuthorizedEmployeeStatus(
  userId: string,
  id: string,
  status: "active" | "inactive",
) {
  const [access, existing] = await Promise.all([
    requireActiveAccess(userId),
    findEmployeeById(id),
  ]);
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Employee not found.");
  }
  assertHotelPermission(access, "update", existing.hotelId);

  const updated = await updateEmployeeStatusById(id, status);
  if (!updated) {
    throw new AppError(404, "NOT_FOUND", "Employee not found.");
  }

  const employee = await findEmployeeById(id);
  if (!employee) throw new Error("Updated employee could not be loaded.");

  await writeAuditLog({
    userId,
    hotelId: employee.hotelId,
    action: status === "active" ? "employee.activated" : "employee.deactivated",
    entityType: "employee",
    entityId: employee.id,
    metadata: {
      name: employee.name,
      status: employee.status,
    },
  });

  return employee;
}

export async function deleteAuthorizedEmployee(userId: string, id: string) {
  const [access, existing] = await Promise.all([
    requireActiveAccess(userId),
    findEmployeeById(id),
  ]);
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Employee not found.");
  }
  assertHotelPermission(access, "delete", existing.hotelId);

  const deleted = await deleteEmployeeById(id);
  if (!deleted) {
    throw new AppError(404, "NOT_FOUND", "Employee not found.");
  }

  await writeAuditLog({
    userId,
    hotelId: existing.hotelId,
    action: "employee.deleted",
    entityType: "employee",
    entityId: existing.id,
    metadata: {
      name: existing.name,
      role: existing.role,
    },
  });

  return { deletedId: existing.id };
}
