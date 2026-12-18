import { AppError } from "@/lib/utils/api";
import { allPermissionDefinitions } from "@/lib/permissions/catalog";
import { requirePageSession } from "@/lib/auth/session";
import {
  listManagedRoles,
  requireGlobalManagementPermission,
  requireStrictGlobalPermission,
} from "@/server/services/management-service";
import { getBrandingForThemeOrDefault } from "@/server/services/branding-service";
import { getUserInitials, RoleManagementShell } from "./role-management-shell";
import { RoleForm } from "./role-form";
import { RolesPermissions } from "./roles-permissions";

type RolesPermissionsPageProps = PageProps<"/role-management">;

export const instant = false;

export default async function RolesPermissionsPage({ searchParams }: RolesPermissionsPageProps) {
  const session = await requirePageSession();
  const query = await searchParams;
  const requestedRoleId = Array.isArray(query.roleId) ? query.roleId[0] : query.roleId;
  const mode = Array.isArray(query.mode) ? query.mode[0] : query.mode;
  const view = Array.isArray(query.view) ? query.view[0] : query.view;
  const isListView = view === "list" || (!requestedRoleId && mode !== "create");

  let access;
  try {
    access = await requireGlobalManagementPermission(session.user.id, "roles.view");
    if (!isListView) {
      await requireStrictGlobalPermission(
        session.user.id,
        mode === "create" ? "roles.create" : "roles.update",
      );
    }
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
  const userInitials = getUserInitials(session.user.name, session.user.email);

  if (isListView) {
    return (
      <RoleManagementShell
        activeHref="/dashboard/roles-permissions"
        branding={branding}
        userInitials={userInitials}
      >
        <RolesPermissions initialRoles={roles} />
      </RoleManagementShell>
    );
  }

  const selectedRole = requestedRoleId
    ? roles.find((role) => role.id === requestedRoleId)
    : mode === "create"
      ? undefined
      : (roles.find((role) => role.kind === "custom") ?? roles[0]);
  const loadError = requestedRoleId && !selectedRole ? "Role not found." : null;

  return (
    <RoleManagementShell
      activeHref="/dashboard/roles-permissions"
      branding={branding}
      userInitials={userInitials}
    >
      <RoleForm
        key={selectedRole?.id ?? mode ?? "create"}
        initialRole={selectedRole ?? null}
        loadError={loadError}
        permissions={permissions}
        backHref="/dashboard/roles-permissions?view=list"
      />
    </RoleManagementShell>
  );
}
