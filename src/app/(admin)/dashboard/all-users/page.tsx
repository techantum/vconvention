import { Suspense } from "react";
import { AppError } from "@/lib/utils/api";
import { requirePageSession } from "@/lib/auth/session";
import { getBrandingForThemeOrDefault } from "@/server/services/branding-service";
import { requireGlobalManagementPermission } from "@/server/services/management-service";
import { RoleManagementShell } from "@/app/(admin)/role-management/role-management-shell";
import { AllUsersClient } from "./all-users-client";

export const instant = false;

function getUserInitials(name?: string | null, email?: string | null): string {
  const source = (name || email || "").trim();
  if (!source) return "U";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

async function AllUsersContent() {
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
  const userInitials = getUserInitials(session.user.name, session.user.email);
  return (
    <RoleManagementShell
      activeHref="/dashboard/all-users"
      branding={branding}
      userInitials={userInitials}
    >
      <AllUsersClient currentUserId={session.user.id} />
    </RoleManagementShell>
  );
}

export default function AllUsersPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-on-surface-muted">Loading users...</p>}>
      <AllUsersContent />
    </Suspense>
  );
}
