import {
  hasGlobalPermission,
  hasPermission,
  hotelIdsForPermission,
  type AccessContext,
} from "./access";

export type ManagedUserAssignmentTarget = {
  roleKey: string;
  isGlobal: boolean;
  hotelId: string | null;
  permissionKeys?: readonly string[];
};

export function isSuperAdminAccess(access: AccessContext): boolean {
  if (access.accountStatus !== "active") return false;
  return access.assignments.some(
    (assignment) =>
      assignment.hotelId === null &&
      assignment.isGlobalRole &&
      assignment.roleKey === "super_admin",
  );
}

export function isSuperAdminTarget(
  assignments: readonly ManagedUserAssignmentTarget[],
): boolean {
  return assignments.some((assignment) => assignment.roleKey === "super_admin");
}

export function canViewManagedUser(
  actor: AccessContext,
  targetAssignments: readonly ManagedUserAssignmentTarget[],
): boolean {
  if (actor.accountStatus !== "active") return false;
  if (hasGlobalPermission(actor, "users.view")) return true;

  const allowedHotels = hotelIdsForPermission(actor, "users.view");
  if (!Array.isArray(allowedHotels) || allowedHotels.length === 0) return false;

  if (
    targetAssignments.some(
      (assignment) =>
        assignment.roleKey === "super_admin" ||
        assignment.isGlobal ||
        assignment.hotelId === null,
    )
  ) {
    return false;
  }

  return targetAssignments.some(
    (assignment) =>
      assignment.hotelId !== null && allowedHotels.includes(assignment.hotelId),
  );
}

export function filterVisibleAssignments<T extends ManagedUserAssignmentTarget>(
  actor: AccessContext,
  targetAssignments: readonly T[],
): T[] {
  if (hasGlobalPermission(actor, "users.view")) {
    return [...targetAssignments];
  }
  const allowedHotels = hotelIdsForPermission(actor, "users.view");
  if (!Array.isArray(allowedHotels) || allowedHotels.length === 0) {
    return [];
  }
  return targetAssignments.filter(
    (assignment) =>
      !assignment.isGlobal &&
      assignment.roleKey !== "super_admin" &&
      assignment.hotelId !== null &&
      allowedHotels.includes(assignment.hotelId),
  );
}

export function canAssignRoleAtScope(
  actor: AccessContext,
  permission: "users.create" | "users.update",
  role: { key: string; isGlobal: boolean },
  hotelId: string | null,
): boolean {
  if (actor.accountStatus !== "active") return false;

  // The Super Admin role must always be global (all hotels) and only assignable by Super Admin.
  if (role.key === "super_admin") {
    return role.isGlobal && hotelId === null && isSuperAdminAccess(actor);
  }

  if (hotelId === null) {
    return role.isGlobal && hasGlobalPermission(actor, permission);
  }

  return !role.isGlobal && hasPermission(actor, permission, hotelId);
}

export function canGrantPermissionsAtScope(
  actor: AccessContext,
  permissionKeys: readonly string[],
  hotelId: string | null,
): boolean {
  if (actor.accountStatus !== "active") return false;
  if (isSuperAdminAccess(actor)) return true;

  return permissionKeys.every((key) =>
    hotelId === null
      ? hasGlobalPermission(actor, key)
      : hasPermission(actor, key, hotelId),
  );
}

export function canManageTargetUser(
  actor: AccessContext,
  targetAssignments: readonly ManagedUserAssignmentTarget[],
): boolean {
  if (actor.accountStatus !== "active") return false;

  const hasGlobalUpdate = hasGlobalPermission(actor, "users.update");
  const allowedHotels = hotelIdsForPermission(actor, "users.update");
  if (!hasGlobalUpdate && (!Array.isArray(allowedHotels) || allowedHotels.length === 0)) {
    return false;
  }

  // Only the Super Admin may manage a Super Admin account.
  if (isSuperAdminTarget(targetAssignments)) {
    return isSuperAdminAccess(actor);
  }

  if (isSuperAdminAccess(actor)) {
    return true;
  }

  // Non-global managers cannot manage global or unassigned users, or users belonging to other hotels.
  if (!hasGlobalUpdate) {
    if (targetAssignments.length === 0) return false;
    const hotelSet = new Set(Array.isArray(allowedHotels) ? allowedHotels : []);
    const allInScope = targetAssignments.every(
      (assignment) =>
        !assignment.isGlobal &&
        assignment.hotelId !== null &&
        hotelSet.has(assignment.hotelId),
    );
    if (!allInScope) return false;
  }

  // Prevent lower-privileged actors from modifying or resetting accounts with permissions they lack.
  for (const assignment of targetAssignments) {
    const targetPermissions = assignment.permissionKeys ?? [];
    for (const key of targetPermissions) {
      const actorHoldsPermission =
        assignment.hotelId === null
          ? hasGlobalPermission(actor, key)
          : hasPermission(actor, key, assignment.hotelId);
      if (!actorHoldsPermission) return false;
    }
  }

  return true;
}

export function canCreateRoleDefinition(
  actor: AccessContext,
  permissionKeys: readonly string[],
): boolean {
  if (actor.accountStatus !== "active") return false;
  if (!hasGlobalPermission(actor, "roles.create")) return false;
  return canGrantPermissionsAtScope(actor, permissionKeys, null);
}

export function canUpdateRoleDefinition(
  actor: AccessContext,
  role: {
    key: string;
    isGlobal: boolean;
    existingPermissions: readonly string[];
  },
  nextPermissions?: readonly string[],
): boolean {
  if (actor.accountStatus !== "active") return false;
  if (role.key === "super_admin") return false;
  if (!hasGlobalPermission(actor, "roles.update")) return false;
  if (isSuperAdminAccess(actor)) return true;

  if (!canGrantPermissionsAtScope(actor, role.existingPermissions, null)) {
    return false;
  }
  if (nextPermissions && !canGrantPermissionsAtScope(actor, nextPermissions, null)) {
    return false;
  }
  return true;
}
