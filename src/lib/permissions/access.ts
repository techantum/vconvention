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

export type AccessRow = {
  accountStatus: string | null;
  hotelId: string | null;
  roleKey: string | null;
  roleName: string | null;
  isGlobalRole: boolean | null;
  permissionKey: string | null;
};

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
      (assignment.roleKey === "super_admin" || assignment.permissions.includes(permission)),
  );
}

export function hasPermission(context: AccessContext, permission: string, hotelId?: string | null) {
  if (context.accountStatus !== "active") return false;
  if (hasGlobalPermission(context, permission)) return true;
  if (!hotelId) return false;
  return context.assignments.some(
    (assignment) => assignment.hotelId === hotelId && assignment.permissions.includes(permission),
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
    if (assignment.hotelId && assignment.permissions.includes(permission)) {
      ids.add(assignment.hotelId);
    }
  }
  return [...ids];
}
