import { and, eq } from "drizzle-orm";
import { user } from "@/lib/db/auth-schema";
import { db } from "@/lib/db/client";
import { permissions, rolePermissions, roles, userHotelRoles } from "@/lib/db/domain-schema";
import type { AccessRow } from "@/lib/permissions/access";

export async function findAccessRows(userId: string): Promise<AccessRow[]> {
  return db
    .select({
      accountStatus: user.status,
      hotelId: userHotelRoles.hotelId,
      roleKey: roles.key,
      roleName: roles.name,
      isGlobalRole: roles.isGlobal,
      permissionKey: permissions.key,
    })
    .from(user)
    .leftJoin(userHotelRoles, eq(userHotelRoles.userId, user.id))
    .leftJoin(roles, and(eq(roles.id, userHotelRoles.roleId), eq(roles.isActive, true)))
    .leftJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
    .leftJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
    .where(eq(user.id, userId));
}
