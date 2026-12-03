import { accessContextFromRows, type AccessContext } from "@/lib/permissions/access";
import { findAccessRows } from "@/server/repositories/access-repository";

export async function loadAccessContext(userId: string): Promise<AccessContext | null> {
  const rows = await findAccessRows(userId);
  return accessContextFromRows(userId, rows);
}

export function toPublicAccess(context: AccessContext) {
  const permissionKeys = [...new Set(context.assignments.flatMap((assignment) => assignment.permissions))].sort();

  return {
    accountStatus: context.accountStatus,
    globalAccess: context.assignments.some(
      (assignment) => assignment.hotelId === null && assignment.isGlobalRole,
    ),
    roles: context.assignments.map((assignment) => ({
      key: assignment.roleKey,
      name: assignment.roleName,
      scope: assignment.hotelId === null ? "global" : "hotel",
      hotelId: assignment.hotelId,
    })),
    permissions: permissionKeys,
  };
}
