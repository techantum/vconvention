import { AppError } from "@/lib/utils/api";
import { requirePageSession } from "@/lib/auth/session";
import { notFound } from "next/navigation";
import { getBrandingForThemeOrDefault } from "@/server/services/branding-service";
import {
  findManagedUserIdBySlug,
  requireGlobalManagementPermission,
} from "@/server/services/management-service";
import { RoleManagementShell } from "@/app/(admin)/role-management/role-management-shell";
import { UserFormClient } from "./user-form-client";

export async function UserManagementPage({
  userId,
  userSlug,
}: {
  userId: string | null;
  userSlug?: string;
}) {
  const session = await requirePageSession();
  let access;
  try {
    access = await requireGlobalManagementPermission(session.user.id, "users.view");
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

  const resolvedUserId = userSlug ? await findManagedUserIdBySlug(userSlug, access) : userId;
  if (userSlug && !resolvedUserId) notFound();

  const branding = await getBrandingForThemeOrDefault();
  return (
    <RoleManagementShell activeHref="/dashboard/all-users" branding={branding}>
      <UserFormClient userId={resolvedUserId} />
    </RoleManagementShell>
  );
}
