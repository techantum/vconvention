import { permissionKeyAliases } from "./catalog";

export type AccountStatus = "active" | "suspended" | "invited";

export type AccessAssignment = {
  hotelId: string | null;
  roleKey: string;
  roleName: string;
  isGlobalRole: boolean;
  permissions: string[];
};

export type AccessContext = {
  userId: string;
  accountStatus: AccountStatus;
  assignments: AccessAssignment[];
};

export type PublicAccessAssignment = Pick<
  AccessAssignment,
  "hotelId" | "roleKey" | "isGlobalRole" | "permissions"
>;

export type PublicAccessContext = {
  accountStatus: AccountStatus;
  isSuperAdmin: boolean;
  assignments: PublicAccessAssignment[];
  roles: {
    key: string;
    name: string;
    scope: "global" | "hotel";
    hotelId: string | null;
  }[];
  permissions: string[];
};

export type AccessRow = {
  accountStatus: string | null;
  hotelId: string | null;
  roleKey: string | null;
  roleName: string | null;
  isGlobalRole: boolean | null;
  permissionKey: string | null;
};

function assignmentHasPermission(assignment: AccessAssignment, permission: string) {
  return permissionKeyAliases(permission).some((key) => assignment.permissions.includes(key));
}

export function normalizeAccountStatus(status: string | null | undefined): AccountStatus {
  if (status === "active" || status === "suspended" || status === "invited") return status;
  return "suspended";
}

export function accessContextFromRows(userId: string, rows: AccessRow[]): AccessContext | null {
  if (rows.length === 0) return null;

  const grouped = new Map<string, AccessAssignment>();
  for (const row of rows) {
    if (!row.roleKey || !row.roleName) continue;
    const groupKey = `${row.roleKey}:${row.hotelId ?? "global"}`;
    const existing = grouped.get(groupKey) ?? {
      hotelId: row.hotelId,
      roleKey: row.roleKey,
      roleName: row.roleName,
      isGlobalRole: Boolean(row.isGlobalRole),
      permissions: [],
    };
    if (row.permissionKey && !existing.permissions.includes(row.permissionKey)) {
      existing.permissions.push(row.permissionKey);
    }
    grouped.set(groupKey, existing);
  }

  return {
    userId,
    accountStatus: normalizeAccountStatus(rows[0]?.accountStatus),
    assignments: [...grouped.values()],
  };
}

export function hasGlobalPermission(context: AccessContext, permission: string) {
  if (context.accountStatus !== "active") return false;
  return context.assignments.some(
    (assignment) =>
      assignment.hotelId === null &&
      assignment.isGlobalRole &&
      (assignment.roleKey === "super_admin" || assignmentHasPermission(assignment, permission)),
  );
}

export function hasPermission(context: AccessContext, permission: string, hotelId?: string | null) {
  if (context.accountStatus !== "active") return false;
  if (hasGlobalPermission(context, permission)) return true;
  if (!hotelId) return false;
  return context.assignments.some(
    (assignment) =>
      assignment.hotelId === hotelId && assignmentHasPermission(assignment, permission),
  );
}

export function hotelIdsForPermission(
  context: AccessContext,
  permission: string,
): "all" | string[] {
  if (hasGlobalPermission(context, permission)) return "all";
  if (context.accountStatus !== "active") return [];

  const ids = new Set<string>();
  for (const assignment of context.assignments) {
    if (assignment.hotelId && assignmentHasPermission(assignment, permission)) {
      ids.add(assignment.hotelId);
    }
  }
  return [...ids];
}

export function toPublicAccess(context: AccessContext) {
  const isActive = context.accountStatus === "active";
  const permissionKeys = isActive
    ? [...new Set(context.assignments.flatMap((assignment) => assignment.permissions))].sort()
    : [];

  return {
    accountStatus: context.accountStatus,
    isSuperAdmin:
      isActive &&
      context.assignments.some(
        (assignment) =>
          assignment.hotelId === null &&
          assignment.isGlobalRole &&
          assignment.roleKey === "super_admin",
      ),
    assignments: isActive
      ? context.assignments.map(({ hotelId, roleKey, isGlobalRole, permissions }) => ({
          hotelId,
          roleKey,
          isGlobalRole,
          permissions,
        }))
      : [],
    roles: isActive
      ? context.assignments.map((assignment) => ({
          key: assignment.roleKey,
          name: assignment.roleName,
          scope: assignment.hotelId === null ? ("global" as const) : ("hotel" as const),
          hotelId: assignment.hotelId,
        }))
      : [],
    permissions: permissionKeys,
  };
}

export function hasPublicPermission(
  context: PublicAccessContext | null,
  permission: string,
  hotelId?: string | null,
) {
  if (!context || context.accountStatus !== "active") return false;
  if (context.isSuperAdmin) return true;

  const keys = permissionKeyAliases(permission);
  return context.assignments.some((assignment) => {
    const matchesScope =
      hotelId === undefined || hotelId === null
        ? assignment.hotelId === null && assignment.isGlobalRole
        : assignment.hotelId === hotelId ||
          (assignment.hotelId === null && assignment.isGlobalRole);
    return matchesScope && keys.some((key) => assignment.permissions.includes(key));
  });
}
