import { AppError } from "@/lib/utils/api";
import { requirePageSession } from "@/lib/auth/session";
import { getBrandingForThemeOrDefault } from "@/server/services/branding-service";
import { requireGlobalManagementPermission } from "@/server/services/management-service";
import { RoleManagementShell } from "@/app/(admin)/role-management/role-management-shell";
import { UserFormClient } from "./user-form-client";

type AddEditUserPageProps = {
  searchParams: Promise<{ userId?: string | string[] }>;
};

export const instant = false;

export default async function AddEditUserPage({ searchParams }: AddEditUserPageProps) {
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

  const query = await searchParams;
  const userId = Array.isArray(query.userId) ? query.userId[0] : query.userId;
  const branding = await getBrandingForThemeOrDefault();
  return (
    <RoleManagementShell activeHref="/dashboard/all-users" branding={branding}>
      <UserFormClient userId={userId ?? null} />
    </RoleManagementShell>
  );
}
