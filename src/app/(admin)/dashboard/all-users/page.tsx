import { AppError } from "@/lib/utils/api";
import { requirePageSession } from "@/lib/auth/session";
import { getBrandingForThemeOrDefault } from "@/server/services/branding-service";
import { requireGlobalManagementPermission } from "@/server/services/management-service";
import { RoleManagementShell } from "@/app/(admin)/role-management/role-management-shell";
import { AllUsersClient } from "./all-users-client";

export const instant = false;

export default async function AllUsersPage() {
  const session = await requirePageSession();
  try {
    await requireGlobalManagementPermission(session.user.id, "users.view");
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

  const branding = await getBrandingForThemeOrDefault();
  return (
    <RoleManagementShell activeHref="/dashboard/all-users" branding={branding}>
      <AllUsersClient />
    </RoleManagementShell>
  );
}
