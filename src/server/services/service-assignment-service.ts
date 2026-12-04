import { eq } from "drizzle-orm";
import { hasPermission, hotelIdsForPermission, type AccessContext } from "@/lib/permissions/access";
import { db } from "@/lib/db/client";
import { hotels } from "@/lib/db/domain-schema";
import { AppError } from "@/lib/utils/api";
import type {
  ServiceAssignmentPayloadInput,
  ServiceAssignmentQueryInput,
} from "@/lib/validations/service-assignments";
import {
  findServiceAssignmentById,
  insertServiceAssignment,
  listServiceAssignments,
  updateServiceAssignmentById,
  updateServiceAssignmentDutyById,
} from "@/server/repositories/service-assignment-repository";
import { loadAccessContext } from "@/server/services/access-service";
import { writeAuditLog } from "@/server/services/audit-service";

async function requireActiveAccess(userId: string): Promise<AccessContext> {
  const access = await loadAccessContext(userId);
  if (!access) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  }
  if (access.accountStatus !== "active") {
    throw new AppError(403, "ACCOUNT_INACTIVE", "This account cannot manage service assignments.");
  }
  return access;
}

function assertHotelPermission(
  access: AccessContext,
  action: "view" | "create" | "update",
  hotelId: string,
) {
  if (!hasPermission(access, `service_manager_assignments.${action}`, hotelId)) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "You do not have permission to manage service assignments for this organisation.",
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
    throw new AppError(400, "INVALID_ORGANISATION", "Choose an active organisation.");
  }
}

export async function listAuthorizedServiceAssignments(
  userId: string,
  query: ServiceAssignmentQueryInput,
) {
  const access = await requireActiveAccess(userId);
  const scope = hotelIdsForPermission(access, "service_manager_assignments.view");

  if (query.hotelId) {
    assertHotelPermission(access, "view", query.hotelId);
  }

  return listServiceAssignments({
    hotelIds: scope === "all" ? undefined : scope,
    hotelId: query.hotelId,
  });
}

export async function getAuthorizedServiceAssignment(userId: string, id: string) {
  const [access, assignment] = await Promise.all([
    requireActiveAccess(userId),
    findServiceAssignmentById(id),
  ]);
  if (!assignment) {
    throw new AppError(404, "NOT_FOUND", "Service assignment not found.");
  }
  assertHotelPermission(access, "view", assignment.hotelId);
  return assignment;
}

export async function createAuthorizedServiceAssignment(
  userId: string,
  input: ServiceAssignmentPayloadInput,
) {
  const access = await requireActiveAccess(userId);
  assertHotelPermission(access, "create", input.hotelId);
  await assertActiveHotel(input.hotelId);

  const id = await insertServiceAssignment(input, userId);
  const created = await findServiceAssignmentById(id);
  if (!created) throw new Error("Created service assignment could not be loaded.");

  await writeAuditLog({
    userId,
    hotelId: created.hotelId,
    action: "service_assignment.created",
    entityType: "service_assignment",
    entityId: created.id,
    metadata: {
      managerName: created.managerName,
      role: created.role,
      floor: created.floor,
      shift: created.shift,
      onDuty: created.onDuty,
    },
  });

  return created;
}

export async function updateAuthorizedServiceAssignment(
  userId: string,
  id: string,
  input: ServiceAssignmentPayloadInput,
) {
  const [access, existing] = await Promise.all([
    requireActiveAccess(userId),
    findServiceAssignmentById(id),
  ]);
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Service assignment not found.");
  }

  assertHotelPermission(access, "update", existing.hotelId);
  assertHotelPermission(access, "update", input.hotelId);
  await assertActiveHotel(input.hotelId);

  const updated = await updateServiceAssignmentById(id, input);
  if (!updated) {
    throw new AppError(404, "NOT_FOUND", "Service assignment not found.");
  }

  const assignment = await findServiceAssignmentById(id);
  if (!assignment) throw new Error("Updated service assignment could not be loaded.");

  await writeAuditLog({
    userId,
    hotelId: assignment.hotelId,
    action: "service_assignment.updated",
    entityType: "service_assignment",
    entityId: assignment.id,
    metadata: {
      managerName: assignment.managerName,
      role: assignment.role,
      floor: assignment.floor,
      shift: assignment.shift,
      onDuty: assignment.onDuty,
    },
  });

  return assignment;
}

export async function setAuthorizedServiceAssignmentDuty(
  userId: string,
  id: string,
  onDuty: boolean,
) {
  const [access, existing] = await Promise.all([
    requireActiveAccess(userId),
    findServiceAssignmentById(id),
  ]);
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Service assignment not found.");
  }
  assertHotelPermission(access, "update", existing.hotelId);

  const updated = await updateServiceAssignmentDutyById(id, onDuty);
  if (!updated) {
    throw new AppError(404, "NOT_FOUND", "Service assignment not found.");
  }

  const assignment = await findServiceAssignmentById(id);
  if (!assignment) throw new Error("Updated service assignment could not be loaded.");

  await writeAuditLog({
    userId,
    hotelId: assignment.hotelId,
    action: onDuty ? "service_assignment.enabled" : "service_assignment.disabled",
    entityType: "service_assignment",
    entityId: assignment.id,
    metadata: {
      managerName: assignment.managerName,
      onDuty: assignment.onDuty,
    },
  });

  return assignment;
}
