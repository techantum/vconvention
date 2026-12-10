import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PersistentDashboardShell } from "@/components/dashboard/persistent-dashboard-shell";
import { auth } from "@/lib/auth/auth";
import { DEFAULT_BRANDING_THEME } from "@/lib/branding/theme";
import { loadAccessContext, toPublicAccess } from "@/server/services/access-service";
import { getBrandingForTheme } from "@/server/services/branding-service";

function initialsFor(name: string | null | undefined) {
  const parts = (name ?? "SA").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

async function DashboardLayoutShell({ children }: { children: React.ReactNode }) {
  await connection();
  const reqHeaders = await headers();
  const session = await auth.api.getSession({ headers: reqHeaders }).catch(() => null);
  if (!session || session.user.status !== "active") {
    redirect("/login");
  }

  const [branding, access] = await Promise.all([
    getBrandingForTheme().catch(() => DEFAULT_BRANDING_THEME),
    loadAccessContext(session.user.id).catch(() => null),
  ]);

  const publicAccess = access && access.accountStatus === "active" ? toPublicAccess(access) : null;

  return (
    <PersistentDashboardShell
      branding={branding}
      userInitials={initialsFor(session.user.name)}
      access={
        publicAccess
          ? { isSuperAdmin: publicAccess.isSuperAdmin, permissions: publicAccess.permissions }
          : { isSuperAdmin: false, permissions: [] }
      }
    >
      {children}
    </PersistentDashboardShell>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={children}>
      <DashboardLayoutShell>{children}</DashboardLayoutShell>
    </Suspense>
  );
}
