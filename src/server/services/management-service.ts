import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, isNull, max, sql } from "drizzle-orm";
import { auth } from "@/lib/auth/auth";
import { account, session, user } from "@/lib/db/auth-schema";
import { db } from "@/lib/db/client";
import {
  auditLogs,
  hotels,
  permissions,
  rolePermissions,
  roles,
  userHotelRoles,
} from "@/lib/db/domain-schema";
import { allPermissionDefinitions } from "@/lib/permissions/catalog";
import {
  hasGlobalPermission,
  hotelIdsForPermission,
  type AccessContext,
} from "@/lib/permissions/access";
import {
  canAssignRoleAtScope,
  canCreateRoleDefinition,
  canGrantPermissionsAtScope,
  canManageTargetUser,
  canUpdateRoleDefinition,
  canViewManagedUser,
  filterVisibleAssignments,
  isSuperAdminTarget,
  type ManagedUserAssignmentTarget,
} from "@/lib/permissions/user-management-policy";
import { createUserSlugMap } from "@/lib/users/user-slug";
import { AppError } from "@/lib/utils/api";
import {
  createRoleSchema,
  createUserSchema,
  resetUserPasswordSchema,
  updateRoleSchema,
  updateUserSchema,
} from "@/lib/validations/management";
import { loadAccessContext } from "@/server/services/access-service";
import { writeAuditLog } from "@/server/services/audit-service";
import {
  assertNoOtherSuperAdminAssignment,
  assertSuperAdminIsGlobal,
  lockSuperAdminAssignmentChanges,
} from "@/server/services/super-admin-guard";

type ManagementTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

const permissionDefinitionsByKey = new Map(
  allPermissionDefinitions().map((definition) => [definition.key, definition] as const),
);

async function resolvePermissionRows(tx: ManagementTransaction, keys: string[]) {
  if (keys.length === 0) return [];

  const definitions = keys.map((key) => permissionDefinitionsByKey.get(key));
  if (definitions.some((definition) => definition === undefined)) {
    throw new AppError(400, "UNKNOWN_PERMISSION", "One or more permissions are unavailable.");
  }

  await tx
    .insert(permissions)
    .values(
      definitions.flatMap((definition) => (definition ? [definition] : [])),
    )
    .onConflictDoNothing({ target: permissions.key });

  const rows = await tx
    .select({ id: permissions.id, key: permissions.key })
    .from(permissions)
    .where(inArray(permissions.key, keys));
  if (rows.length !== keys.length) {
    throw new AppError(400, "UNKNOWN_PERMISSION", "One or more permissions are unavailable.");
  }

  const [superAdminRole] = await tx
    .select({ id: roles.id })
    .from(roles)
    .where(eq(roles.key, "super_admin"))
    .limit(1);
  if (superAdminRole) {
    await tx
      .insert(rolePermissions)
      .values(rows.map((permission) => ({ roleId: superAdminRole.id, permissionId: permission.id })))
      .onConflictDoNothing();
  }

  return rows;
}

function hasManagementPermission(access: AccessContext, permission: string): boolean {
  if (hasGlobalPermission(access, permission)) return true;
  const scoped = hotelIdsForPermission(access, permission);
  return Array.isArray(scoped) && scoped.length > 0;
}

export async function requireGlobalManagementPermission(userId: string, permission: string) {
  const access = await loadAccessContext(userId);
  if (!access || !hasManagementPermission(access, permission)) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to manage users and access.");
  }
  return access;
}

export async function requireStrictGlobalPermission(userId: string, permission: string) {
  const access = await loadAccessContext(userId);
  if (!access || !hasGlobalPermission(access, permission)) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Global role management permission is required for this action.",
    );
  }
  return access;
}

function assertCanGrantAtScope(access: AccessContext, keys: string[], hotelId: string | null) {
  if (!canGrantPermissionsAtScope(access, keys, hotelId)) {
    throw new AppError(403, "FORBIDDEN", "You cannot grant permissions you do not have at this scope.");
  }
}

async function loadTargetUserAssignments(
  targetUserId: string,
): Promise<ManagedUserAssignmentTarget[]> {
  const rows = await db
    .select({
      assignmentId: userHotelRoles.id,
      roleKey: roles.key,
      isGlobal: roles.isGlobal,
      hotelId: userHotelRoles.hotelId,
      permissionKey: permissions.key,
    })
    .from(userHotelRoles)
    .innerJoin(roles, eq(roles.id, userHotelRoles.roleId))
    .leftJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
    .leftJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
    .where(eq(userHotelRoles.userId, targetUserId));

  const grouped = new Map<
    string,
    { roleKey: string; isGlobal: boolean; hotelId: string | null; permissionKeys: string[] }
  >();
  for (const row of rows) {
    const existing = grouped.get(row.assignmentId) ?? {
      roleKey: row.roleKey,
      isGlobal: row.isGlobal,
      hotelId: row.hotelId,
      permissionKeys: [],
    };
    if (row.permissionKey && !existing.permissionKeys.includes(row.permissionKey)) {
      existing.permissionKeys.push(row.permissionKey);
    }
    grouped.set(row.assignmentId, existing);
  }
  return [...grouped.values()];
}

function assertCanManageTarget(
  access: AccessContext,
  targetAssignments: readonly ManagedUserAssignmentTarget[],
) {
  if (!canManageTargetUser(access, targetAssignments)) {
    if (isSuperAdminTarget(targetAssignments)) {
      throw new AppError(
        403,
        "FORBIDDEN",
        "Only the Super Admin can manage the Super Admin account.",
      );
    }
    throw new AppError(
      403,
      "FORBIDDEN",
      "You do not have permission to manage this user.",
    );
  }
}

async function assertActiveGlobalRoleManager(tx: ManagementTransaction) {
  const requiredPermissions = ["roles.view", "roles.update", "roles.create"] as const;
  const rows = await tx
    .select({ roleId: roles.id, permissionKey: permissions.key })
    .from(roles)
    .innerJoin(
      userHotelRoles,
      and(eq(userHotelRoles.roleId, roles.id), isNull(userHotelRoles.hotelId)),
    )
    .innerJoin(user, eq(user.id, userHotelRoles.userId))
    .innerJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
    .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
    .where(
      and(
        eq(roles.isGlobal, true),
        eq(roles.isActive, true),
        eq(user.status, "active"),
        inArray(permissions.key, [...requiredPermissions]),
      ),
    );
  const grantsByRole = new Map<string, Set<string>>();
  for (const row of rows) {
    const grants = grantsByRole.get(row.roleId) ?? new Set<string>();
    grants.add(row.permissionKey);
    grantsByRole.set(row.roleId, grants);
  }
  const hasActiveManager = [...grantsByRole.values()].some((grants) =>
    requiredPermissions.every((permission) => grants.has(permission)),
  );
  if (!hasActiveManager) {
    throw new AppError(
      409,
      "LAST_GLOBAL_ROLE_MANAGER",
      "At least one active user must retain an active global role with role view, update, and create permissions.",
    );
  }
}

async function permissionKeysForRole(roleId: string) {
  const rows = await db
    .select({ key: permissions.key })
    .from(rolePermissions)
    .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
    .where(eq(rolePermissions.roleId, roleId));
  return rows.map((row) => row.key).sort();
}

async function validateAssignment(
  roleId: string,
  hotelId: string | null,
  access: AccessContext,
  permission: "users.create" | "users.update",
) {
  const [role] = await db.select().from(roles).where(eq(roles.id, roleId)).limit(1);
  if (!role || !role.isActive) {
    throw new AppError(400, "INVALID_ROLE", "Choose an active role.");
  }
  assertSuperAdminIsGlobal(role, hotelId);
  if (role.isGlobal !== (hotelId === null)) {
    throw new AppError(
      400,
      "INVALID_ROLE_SCOPE",
      "This role cannot be assigned at the selected scope.",
    );
  }
  if (!canAssignRoleAtScope(access, permission, role, hotelId)) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "You do not have permission to assign this role for the selected hotel.",
    );
  }
  if (hotelId) {
    const [hotel] = await db
      .select({ id: hotels.id })
      .from(hotels)
      .where(and(eq(hotels.id, hotelId), eq(hotels.status, "active")))
      .limit(1);
    if (!hotel) throw new AppError(400, "INVALID_HOTEL", "Choose an active hotel.");
  }
  assertCanGrantAtScope(access, await permissionKeysForRole(role.id), hotelId);
  return role;
}

async function lockAssignableRole(
  tx: ManagementTransaction,
  roleId: string,
  hotelId: string | null,
  access: AccessContext,
  permission: "users.create" | "users.update",
) {
  const [role] = await tx.select().from(roles).where(eq(roles.id, roleId)).limit(1).for("update");
  if (!role || !role.isActive) {
    throw new AppError(400, "INVALID_ROLE", "Choose an active role.");
  }
  assertSuperAdminIsGlobal(role, hotelId);
  if (role.isGlobal !== (hotelId === null)) {
    throw new AppError(
      400,
      "INVALID_ROLE_SCOPE",
      "This role cannot be assigned at the selected scope.",
    );
  }
  if (!canAssignRoleAtScope(access, permission, role, hotelId)) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "You do not have permission to assign this role for the selected hotel.",
    );
  }
  const grants = await tx
    .select({ key: permissions.key })
    .from(rolePermissions)
    .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
    .where(eq(rolePermissions.roleId, role.id));
  assertCanGrantAtScope(
    access,
    grants.map((grant) => grant.key),
    hotelId,
  );
  return role;
}

export async function listManagedUsers(access?: AccessContext) {
  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      status: user.status,
      roleId: roles.id,
      roleKey: roles.key,
      roleName: roles.name,
      isGlobal: roles.isGlobal,
      hotelId: hotels.id,
      hotelName: hotels.name,
    })
    .from(user)
    .leftJoin(userHotelRoles, eq(userHotelRoles.userId, user.id))
    .leftJoin(roles, eq(roles.id, userHotelRoles.roleId))
    .leftJoin(hotels, eq(hotels.id, userHotelRoles.hotelId))
    .orderBy(asc(user.name), asc(user.email));

  const users = new Map<
    string,
    {
      id: string;
      name: string;
      email: string;
      status: string;
      assignments: {
        roleId: string;
        roleKey: string;
        roleName: string;
        isGlobal: boolean;
        hotelId: string | null;
        hotelName: string | null;
      }[];
    }
  >();

  for (const row of rows) {
    const entry = users.get(row.id) ?? {
      id: row.id,
      name: row.name,
      email: row.email,
      status: row.status,
      assignments: [],
    };
    if (row.roleId && row.roleKey && row.roleName) {
      entry.assignments.push({
        roleId: row.roleId,
        roleKey: row.roleKey,
        roleName: row.roleName,
        isGlobal: Boolean(row.isGlobal),
        hotelId: row.hotelId,
        hotelName: row.hotelName,
      });
    }
    users.set(row.id, entry);
  }

  const scopedUsers = [...users.values()]
    .filter((entry) => !access || canViewManagedUser(access, entry.assignments))
    .map((entry) => ({
      ...entry,
      assignments: access
        ? filterVisibleAssignments(access, entry.assignments)
        : entry.assignments,
    }));

  const lastLoginByUser = new Map<string, Date>();
  const userIds = scopedUsers.map((entry) => entry.id);
  if (userIds.length > 0) {
    const [loginAuditRows, sessionRows] = await Promise.all([
      db
        .select({
          userId: auditLogs.userId,
          lastLoginAt: max(auditLogs.createdAt),
        })
        .from(auditLogs)
        .where(
          and(
            eq(auditLogs.action, "auth.session_created"),
            inArray(auditLogs.userId, userIds),
          ),
        )
        .groupBy(auditLogs.userId),
      db
        .select({
          userId: session.userId,
          lastLoginAt: max(session.createdAt),
        })
        .from(session)
        .where(inArray(session.userId, userIds))
        .groupBy(session.userId),
    ]);

    for (const login of [...loginAuditRows, ...sessionRows]) {
      if (!login.userId || !login.lastLoginAt) continue;
      const current = lastLoginByUser.get(login.userId);
      if (!current || login.lastLoginAt > current) {
        lastLoginByUser.set(login.userId, login.lastLoginAt);
      }
    }
  }

  return scopedUsers.map((entry) => ({
    id: entry.id,
    name: entry.name,
    email: entry.email,
    status: entry.status,
    lastLoginAt: lastLoginByUser.get(entry.id) ?? null,
    assignments: entry.assignments.map(({ roleId, roleKey, roleName, hotelId, hotelName }) => ({
      roleId,
      roleKey,
      roleName,
      hotelId,
      hotelName,
    })),
  }));
}

export async function getManagedUser(userId: string, access?: AccessContext) {
  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      status: user.status,
      createdAt: user.createdAt,
      roleId: roles.id,
      roleKey: roles.key,
      roleName: roles.name,
      isGlobal: roles.isGlobal,
      hotelId: hotels.id,
      hotelName: hotels.name,
    })
    .from(user)
    .leftJoin(userHotelRoles, eq(userHotelRoles.userId, user.id))
    .leftJoin(roles, eq(roles.id, userHotelRoles.roleId))
    .leftJoin(hotels, eq(hotels.id, userHotelRoles.hotelId))
    .where(eq(user.id, userId));
  const first = rows[0];
  if (!first) throw new AppError(404, "USER_NOT_FOUND", "User not found.");

  const assignments = rows.flatMap((row) =>
    row.roleId && row.roleKey && row.roleName
      ? [
          {
            roleId: row.roleId,
            roleKey: row.roleKey,
            roleName: row.roleName,
            isGlobal: Boolean(row.isGlobal),
            hotelId: row.hotelId,
            hotelName: row.hotelName,
          },
        ]
      : [],
  );

  if (access && !canViewManagedUser(access, assignments)) {
    throw new AppError(403, "FORBIDDEN", "You do not have permission to view this user.");
  }

  const visibleAssignments = access
    ? filterVisibleAssignments(access, assignments)
    : assignments;
  const primary = visibleAssignments[0] ?? null;

  return {
    id: first.id,
    name: first.name,
    email: first.email,
    phone: first.phone,
    status: first.status,
    createdAt: first.createdAt,
    roleId: primary?.roleId ?? null,
    roleKey: primary?.roleKey ?? null,
    roleName: primary?.roleName ?? null,
    hotelId: primary?.hotelId ?? null,
    hotelName: primary?.hotelName ?? null,
    assignment: primary
      ? {
          roleId: primary.roleId,
          roleKey: primary.roleKey,
          roleName: primary.roleName,
          hotelId: primary.hotelId,
          hotelName: primary.hotelName,
        }
      : null,
  };
}

export async function findManagedUserIdBySlug(slug: string, access?: AccessContext) {
  const users = access
    ? (await listManagedUsers(access)).map((entry) => ({ id: entry.id, name: entry.name }))
    : await db.select({ id: user.id, name: user.name }).from(user);
  const userWithExactId = users.find((entry) => entry.id === slug);
  if (userWithExactId) return userWithExactId.id;

  const slugById = createUserSlugMap(users);
  return users.find((entry) => slugById.get(entry.id) === slug)?.id ?? null;
}

export async function createManagedUser(actorId: string, input: unknown) {
  const access = await requireGlobalManagementPermission(actorId, "users.create");
  const data = createUserSchema.parse(input);
  const role = await validateAssignment(data.roleId, data.hotelId, access, "users.create");
  const email = data.email.toLowerCase();
  const [existing] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, email))
    .limit(1);
  if (existing)
    throw new AppError(409, "EMAIL_IN_USE", "An account with this email already exists.");

  const userId = randomUUID();
  const context = await auth.$context;
  const passwordHash = await context.password.hash(data.password);

  await db.transaction(async (tx) => {
    await lockAssignableRole(tx, role.id, data.hotelId, access, "users.create");
    if (role.key === "super_admin") {
      await lockSuperAdminAssignmentChanges(tx);
      await assertNoOtherSuperAdminAssignment(tx, userId);
    }
    await tx.insert(user).values({
      id: userId,
      name: data.name,
      email,
      phone: data.phone || null,
      emailVerified: true,
      status: "active",
    });
    await tx.insert(userHotelRoles).values({
      userId,
      roleId: role.id,
      hotelId: data.hotelId,
    });
    await tx.insert(account).values({
      id: randomUUID(),
      accountId: userId,
      providerId: "credential",
      userId,
      password: passwordHash,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });

  await writeAuditLog({
    userId: actorId,
    action: "users.created",
    entityType: "user",
    entityId: userId,
    metadata: { email, role: role.key, hotelId: data.hotelId },
  });

  return {
    user: await getManagedUser(userId),
  };
}

async function ensureActiveSuperAdminRemains(
  tx: ManagementTransaction,
  targetUserId: string,
  keepsGlobalSuperAdmin: boolean,
  assignsGlobalSuperAdmin: boolean,
) {
  // Serialize admin changes so concurrent updates cannot remove the final active administrator.
  await lockSuperAdminAssignmentChanges(tx);
  if (assignsGlobalSuperAdmin) {
    await assertNoOtherSuperAdminAssignment(tx, targetUserId);
  }
  if (keepsGlobalSuperAdmin) return;
  const [current] = await tx
    .select({ id: userHotelRoles.id })
    .from(userHotelRoles)
    .innerJoin(roles, eq(roles.id, userHotelRoles.roleId))
    .innerJoin(user, eq(user.id, userHotelRoles.userId))
    .where(
      and(
        eq(userHotelRoles.userId, targetUserId),
        eq(roles.key, "super_admin"),
        isNull(userHotelRoles.hotelId),
        eq(user.status, "active"),
      ),
    )
    .limit(1);
  if (!current) return;

  const otherAdmins = await tx
    .select({ id: userHotelRoles.id })
    .from(userHotelRoles)
    .innerJoin(roles, eq(roles.id, userHotelRoles.roleId))
    .innerJoin(user, eq(user.id, userHotelRoles.userId))
    .where(
      and(eq(roles.key, "super_admin"), isNull(userHotelRoles.hotelId), eq(user.status, "active")),
    );
  if (otherAdmins.length <= 1) {
    throw new AppError(409, "LAST_SUPER_ADMIN", "At least one active Super Admin must remain.");
  }
}

export async function updateManagedUser(actorId: string, targetUserId: string, input: unknown) {
  const access = await requireGlobalManagementPermission(actorId, "users.update");
  const data = updateUserSchema.parse(input);
  const [target] = await db.select().from(user).where(eq(user.id, targetUserId)).limit(1);
  if (!target) throw new AppError(404, "USER_NOT_FOUND", "User not found.");

  const targetAssignments = await loadTargetUserAssignments(targetUserId);
  assertCanManageTarget(access, targetAssignments);

  const role = data.roleId
    ? await validateAssignment(data.roleId, data.hotelId!, access, "users.update")
    : undefined;

  if (data.status === "suspended" && actorId === targetUserId) {
    throw new AppError(409, "CANNOT_SUSPEND_SELF", "You cannot suspend your own account.");
  }
  const nextStatus = data.status ?? target.status;
  const nextIsSuperAdmin = role
    ? role.key === "super_admin" && role.isGlobal && data.hotelId === null
    : undefined;
  const [existingGlobalAdmin] = await db
    .select({ id: userHotelRoles.id })
    .from(userHotelRoles)
    .innerJoin(roles, eq(roles.id, userHotelRoles.roleId))
    .where(
      and(
        eq(userHotelRoles.userId, targetUserId),
        eq(roles.key, "super_admin"),
        isNull(userHotelRoles.hotelId),
      ),
    )
    .limit(1);

  await db.transaction(async (tx) => {
    const [lockedTarget] = await tx
      .select({ status: user.status })
      .from(user)
      .where(eq(user.id, targetUserId))
      .limit(1)
      .for("update");
    if (!lockedTarget) throw new AppError(404, "USER_NOT_FOUND", "User not found.");

    const [superAdminAssignment] = await tx
      .select({ id: userHotelRoles.id })
      .from(userHotelRoles)
      .innerJoin(roles, eq(roles.id, userHotelRoles.roleId))
      .where(
        and(eq(userHotelRoles.userId, targetUserId), eq(roles.key, "super_admin")),
      )
      .limit(1);

    if (data.status === "suspended" && superAdminAssignment) {
      throw new AppError(
        409,
        "SUPER_ADMIN_CANNOT_BE_DISABLED",
        "The Super Admin account cannot be disabled.",
      );
    }
    if (role && superAdminAssignment && (role.key !== "super_admin" || data.hotelId !== null)) {
      throw new AppError(
        409,
        "SUPER_ADMIN_ROLE_PROTECTED",
        "The global Super Admin role cannot be changed or removed.",
      );
    }
    if (role) {
      await lockAssignableRole(tx, role.id, data.hotelId!, access, "users.update");
    }
    await ensureActiveSuperAdminRemains(
      tx,
      targetUserId,
      nextStatus === "active" && (nextIsSuperAdmin ?? Boolean(existingGlobalAdmin)),
      Boolean(nextIsSuperAdmin && role),
    );
    const updates: Partial<typeof user.$inferInsert> = {};
    if (data.name !== undefined) updates.name = data.name;
    if (data.phone !== undefined) updates.phone = data.phone || null;
    if (data.status !== undefined) updates.status = data.status;
    if (Object.keys(updates).length > 0) {
      await tx.update(user).set(updates).where(eq(user.id, targetUserId));
    }
    if (role) {
      await tx.delete(userHotelRoles).where(eq(userHotelRoles.userId, targetUserId));
      await tx.insert(userHotelRoles).values({
        userId: targetUserId,
        roleId: role.id,
        hotelId: data.hotelId!,
      });
    }
    if (data.status === "suspended") {
      await tx.delete(session).where(eq(session.userId, targetUserId));
    }
  });

  await writeAuditLog({
    userId: actorId,
    action: data.status === "suspended" ? "users.suspended" : "users.updated",
    entityType: "user",
    entityId: targetUserId,
    metadata: { fields: Object.keys(data) },
  });
  return getManagedUser(targetUserId);
}

export async function resetManagedUserPassword(
  actorId: string,
  targetUserId: string,
  input: unknown,
) {
  const access = await requireGlobalManagementPermission(actorId, "users.update");
  const { password } = resetUserPasswordSchema.parse(input);
  const [target] = await db
    .select({ id: user.id, status: user.status })
    .from(user)
    .where(eq(user.id, targetUserId))
    .limit(1);
  if (!target) throw new AppError(404, "USER_NOT_FOUND", "User not found.");
  const targetAssignments = await loadTargetUserAssignments(targetUserId);
  assertCanManageTarget(access, targetAssignments);
  const context = await auth.$context;
  const passwordHash = await context.password.hash(password);
  await db.transaction(async (tx) => {
    const [lockedTarget] = await tx
      .select({ id: user.id, status: user.status })
      .from(user)
      .where(eq(user.id, targetUserId))
      .limit(1)
      .for("update");
    if (!lockedTarget) throw new AppError(404, "USER_NOT_FOUND", "User not found.");
    const [credential] = await tx
      .select({ id: account.id })
      .from(account)
      .where(and(eq(account.userId, targetUserId), eq(account.providerId, "credential")))
      .limit(1)
      .for("update");
    const now = new Date();
    if (credential) {
      await tx
        .update(account)
        .set({ password: passwordHash, updatedAt: now })
        .where(eq(account.id, credential.id));
    } else {
      await tx.insert(account).values({
        id: randomUUID(),
        accountId: targetUserId,
        providerId: "credential",
        userId: targetUserId,
        password: passwordHash,
        createdAt: now,
        updatedAt: now,
      });
    }

    if (lockedTarget.status === "invited") {
      const [globalSuperAdmin] = await tx
        .select({ id: userHotelRoles.id })
        .from(userHotelRoles)
        .innerJoin(roles, eq(roles.id, userHotelRoles.roleId))
        .where(
          and(
            eq(userHotelRoles.userId, targetUserId),
            eq(roles.key, "super_admin"),
            eq(roles.isActive, true),
            isNull(userHotelRoles.hotelId),
          ),
        )
        .limit(1);
      await ensureActiveSuperAdminRemains(
        tx,
        targetUserId,
        Boolean(globalSuperAdmin),
        Boolean(globalSuperAdmin),
      );
      await tx
        .update(user)
        .set({ status: "active", emailVerified: true })
        .where(eq(user.id, targetUserId));
    }

    await tx.delete(session).where(eq(session.userId, targetUserId));
  });

  await writeAuditLog({
    userId: actorId,
    action: "users.password_reset",
    entityType: "user",
    entityId: targetUserId,
  });
  return { passwordChanged: true };
}

export async function listManagedRoles(access?: AccessContext) {
  const scopedHotels = access ? hotelIdsForPermission(access, "roles.view") : "all";
  const countWhere =
    scopedHotels === "all"
      ? undefined
      : scopedHotels.length > 0
        ? inArray(userHotelRoles.hotelId, scopedHotels)
        : sql`false`;

  const [rows, assignmentCounts] = await Promise.all([
    db
      .select({
        id: roles.id,
        key: roles.key,
        name: roles.name,
        description: roles.description,
        kind: roles.kind,
        isGlobal: roles.isGlobal,
        isActive: roles.isActive,
        permissionKey: permissions.key,
      })
      .from(roles)
      .leftJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
      .leftJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
      .orderBy(asc(roles.name), asc(permissions.key)),
    db
      .select({
        roleId: userHotelRoles.roleId,
        assignedUserCount: sql<number>`count(distinct ${userHotelRoles.userId})::int`,
      })
      .from(userHotelRoles)
      .where(countWhere)
      .groupBy(userHotelRoles.roleId),
  ]);
  const assignedUserCounts = new Map(
    assignmentCounts.map((assignment) => [assignment.roleId, assignment.assignedUserCount]),
  );

  const roleMap = new Map<
    string,
    {
      id: string;
      key: string;
      name: string;
      description: string | null;
      kind: "system" | "custom";
      isGlobal: boolean;
      isActive: boolean;
      permissions: string[];
      assignedUserCount: number;
    }
  >();
  for (const row of rows) {
    const item = roleMap.get(row.id) ?? {
      id: row.id,
      key: row.key,
      name: row.name,
      description: row.description,
      kind: row.kind,
      isGlobal: row.isGlobal,
      isActive: row.isActive,
      permissions: [],
      assignedUserCount: assignedUserCounts.get(row.id) ?? 0,
    };
    if (row.permissionKey) item.permissions.push(row.permissionKey);
    roleMap.set(row.id, item);
  }
  return [...roleMap.values()];
}

export async function createManagedRole(actorId: string, input: unknown) {
  const access = await requireStrictGlobalPermission(actorId, "roles.create");
  const data = createRoleSchema.parse(input);
  if (!canCreateRoleDefinition(access, data.permissions)) {
    throw new AppError(403, "FORBIDDEN", "You cannot grant permissions you do not have.");
  }
  const key = data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!key)
    throw new AppError(400, "INVALID_ROLE_NAME", "Role name must include a letter or number.");

  const [existing] = await db
    .select({ id: roles.id })
    .from(roles)
    .where(eq(roles.key, key))
    .limit(1);
  if (existing)
    throw new AppError(409, "ROLE_NAME_IN_USE", "A role with this name already exists.");
  const roleId = randomUUID();

  await db.transaction(async (tx) => {
    const permissionRows = await resolvePermissionRows(tx, data.permissions);
    await tx.insert(roles).values({
      id: roleId,
      key,
      name: data.name,
      description: data.description || null,
      kind: "custom",
      isGlobal: false,
      isActive: true,
    });
    if (permissionRows.length) {
      await tx
        .insert(rolePermissions)
        .values(permissionRows.map((permission) => ({ roleId, permissionId: permission.id })));
    }
  });
  await writeAuditLog({
    userId: actorId,
    action: "roles.created",
    entityType: "role",
    entityId: roleId,
    metadata: { key, permissions: data.permissions },
  });
  return (await listManagedRoles()).find((role) => role.id === roleId)!;
}

export async function updateManagedRole(actorId: string, roleId: string, input: unknown) {
  const access = await requireStrictGlobalPermission(actorId, "roles.update");
  const data = updateRoleSchema.parse(input);
  const [role] = await db.select().from(roles).where(eq(roles.id, roleId)).limit(1);
  if (!role) throw new AppError(404, "ROLE_NOT_FOUND", "Role not found.");
  if (role.key === "super_admin") {
    throw new AppError(
      409,
      "PROTECTED_ROLE",
      "The Super Admin role is protected and cannot be modified.",
    );
  }
  const existingPermissions = await permissionKeysForRole(role.id);
  if (
    !canUpdateRoleDefinition(
      access,
      { key: role.key, isGlobal: role.isGlobal, existingPermissions },
      data.permissions,
    )
  ) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "You cannot modify a role with permissions you do not hold globally.",
    );
  }
  let nextKey: string | undefined;
  if (data.name) {
    const normalizedKey = data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
    if (role.kind === "custom") {
      nextKey = normalizedKey;
      if (!nextKey)
        throw new AppError(400, "INVALID_ROLE_NAME", "Role name must include a letter or number.");
    }
    const [collision] = await db
      .select({ id: roles.id })
      .from(roles)
      .where(role.kind === "custom" ? eq(roles.key, normalizedKey) : eq(roles.name, data.name))
      .limit(1);
    if (collision && collision.id !== roleId) {
      throw new AppError(409, "ROLE_NAME_IN_USE", "A role with this name already exists.");
    }
  }
  await db.transaction(async (tx) => {
    if (role.isGlobal) {
      await tx
        .select({ id: roles.id })
        .from(roles)
        .where(eq(roles.isGlobal, true))
        .orderBy(asc(roles.id))
        .for("update");
    }
    const [lockedRole] = await tx
      .select()
      .from(roles)
      .where(eq(roles.id, roleId))
      .limit(1)
      .for("update");
    if (!lockedRole) throw new AppError(404, "ROLE_NOT_FOUND", "Role not found.");
    const permissionRows =
      data.permissions === undefined
        ? undefined
        : await resolvePermissionRows(tx, data.permissions);
    if (data.isActive === false && lockedRole.kind === "custom") {
      const [assignment] = await tx
        .select({ id: userHotelRoles.id })
        .from(userHotelRoles)
        .where(eq(userHotelRoles.roleId, roleId))
        .limit(1);
      if (assignment) {
        throw new AppError(409, "ROLE_IN_USE", "Reassign users before deactivating this role.");
      }
    }
    const updates: Partial<typeof roles.$inferInsert> = { updatedAt: new Date() };
    if (data.name !== undefined) {
      updates.name = data.name;
      if (nextKey !== undefined) updates.key = nextKey;
    }
    if (data.description !== undefined) updates.description = data.description || null;
    if (data.isActive !== undefined) updates.isActive = data.isActive;
    await tx.update(roles).set(updates).where(eq(roles.id, roleId));
    if (permissionRows !== undefined) {
      await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));
      if (permissionRows.length) {
        await tx
          .insert(rolePermissions)
          .values(permissionRows.map((permission) => ({ roleId, permissionId: permission.id })));
      }
    }
    if (
      lockedRole.isGlobal &&
      (data.permissions !== undefined || data.isActive !== undefined)
    ) {
      await assertActiveGlobalRoleManager(tx);
    }
  });
  await writeAuditLog({
    userId: actorId,
    action: data.isActive === false ? "roles.deactivated" : "roles.updated",
    entityType: "role",
    entityId: roleId,
    metadata: { fields: Object.keys(data), permissions: data.permissions },
  });
  return (await listManagedRoles()).find((item) => item.id === roleId)!;
}

