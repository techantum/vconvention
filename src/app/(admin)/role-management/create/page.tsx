import { AppError } from "@/lib/utils/api";
import { allPermissionDefinitions } from "@/lib/permissions/catalog";
import { requirePageSession } from "@/lib/auth/session";
import {
  requireGlobalManagementPermission,
  requireStrictGlobalPermission,
} from "@/server/services/management-service";
import { getBrandingForThemeOrDefault } from "@/server/services/branding-service";
import { RoleForm } from "../role-form";
import { getUserInitials, RoleManagementShell } from "../role-management-shell";

export const instant = false;

export default async function CreateRolePage() {
  const session = await requirePageSession();
  try {
    await requireGlobalManagementPermission(session.user.id, "roles.view");
    await requireStrictGlobalPermission(session.user.id, "roles.create");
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

  const [permissions, branding] = await Promise.all([
    Promise.resolve(allPermissionDefinitions()),
    getBrandingForThemeOrDefault(),
  ]);

  return (
    <RoleManagementShell
      activeHref="/dashboard/roles-permissions"
      branding={branding}
      userInitials={getUserInitials(session.user.name, session.user.email)}
    >
      <RoleForm
        key="create"
        initialRole={null}
        loadError={null}
        permissions={permissions}
      />
    </RoleManagementShell>
  );
}
