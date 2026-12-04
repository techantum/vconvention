import { AppError } from "@/lib/utils/api";
import { allPermissionDefinitions } from "@/lib/permissions/catalog";
import { requirePageSession } from "@/lib/auth/session";
import {
  listManagedRoles,
  requireGlobalManagementPermission,
} from "@/server/services/management-service";
import { getBrandingForThemeOrDefault } from "@/server/services/branding-service";
import { RoleManagementShell } from "./role-management-shell";
import { RoleForm } from "./role-form";
import { RolesPermissions } from "./roles-permissions";

type RolesPermissionsPageProps = PageProps<"/role-management">;

export const instant = false;

export default async function RolesPermissionsPage({ searchParams }: RolesPermissionsPageProps) {
  const session = await requirePageSession();
  try {
    await requireGlobalManagementPermission(session.user.id, "roles.view");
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

  const query = await searchParams;
  const requestedRoleId = Array.isArray(query.roleId) ? query.roleId[0] : query.roleId;
  const mode = Array.isArray(query.mode) ? query.mode[0] : query.mode;
  const view = Array.isArray(query.view) ? query.view[0] : query.view;
  const [roles, permissions, branding] = await Promise.all([
    listManagedRoles(),
    Promise.resolve(allPermissionDefinitions()),
    getBrandingForThemeOrDefault(),
  ]);

  if (view === "list" || (!requestedRoleId && mode !== "create")) {
    return (
      <RoleManagementShell activeHref="/dashboard/roles-permissions" branding={branding}>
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
    <RoleManagementShell activeHref="/dashboard/roles-permissions" branding={branding}>
      <RoleForm
        key={selectedRole?.id ?? mode ?? "create"}
        initialRole={selectedRole ?? null}
        loadError={loadError}
        permissions={permissions}
        roleOptions={roles}
        editorHref="/dashboard/roles-permissions"
        backHref="/dashboard/roles-permissions?view=list"
      />
    </RoleManagementShell>
  );
}
