import { AppError } from "@/lib/utils/api";
import { allPermissionDefinitions } from "@/lib/permissions/catalog";
import { requirePageSession } from "@/lib/auth/session";
import { getServerRouteState } from "@/lib/navigation/server-route-state";
import {
  listManagedRoles,
  requireGlobalManagementPermission,
  requireStrictGlobalPermission,
} from "@/server/services/management-service";
import { getBrandingForThemeOrDefault } from "@/server/services/branding-service";
import { RoleForm } from "../role-form";
import { getUserInitials, RoleManagementShell } from "../role-management-shell";

export const instant = false;

export default async function EditRolePage({
  searchParams,
}: {
  searchParams: Promise<{ roleId?: string | string[] }>;
}) {
  const [session, query, routeState] = await Promise.all([
    requirePageSession(),
    searchParams,
    getServerRouteState<{ roleId?: string }>("role-management"),
  ]);
  const requestedRoleId =
    (Array.isArray(query.roleId) ? query.roleId[0] : query.roleId) ?? routeState.roleId;

  let access;
  try {
    access = await requireGlobalManagementPermission(session.user.id, "roles.view");
    await requireStrictGlobalPermission(session.user.id, "roles.update");
  } catch (error) {
    if (error instanceof AppError && error.status === 403) {
      return (
        <main className="p-8">
          <p role="alert" className="text-sm text-on-error-container">
            You do not have permission to manage users and access.
          </p>
        </main>
      );
    }
    throw error;
  }

  const [roles, permissions, branding] = await Promise.all([
    listManagedRoles(access),
    Promise.resolve(allPermissionDefinitions()),
    getBrandingForThemeOrDefault(),
  ]);
  const selectedRole = requestedRoleId
    ? roles.find((role) => role.id === requestedRoleId)
    : undefined;
  const loadError = !requestedRoleId
    ? "Role ID is missing."
    : !selectedRole
      ? "Role not found."
      : null;

  return (
    <RoleManagementShell
      activeHref="/dashboard/roles-permissions"
      branding={branding}
      userInitials={getUserInitials(session.user.name, session.user.email)}
    >
      <RoleForm
        key={selectedRole?.id ?? "edit"}
        initialRole={selectedRole ?? null}
        loadError={loadError}
        permissions={permissions}
      />
    </RoleManagementShell>
  );
}
