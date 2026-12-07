import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { PersistentDashboardShell } from "@/components/dashboard/persistent-dashboard-shell";
import { auth } from "@/lib/auth/auth";
import { DEFAULT_BRANDING_THEME } from "@/lib/branding/theme";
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
  const branding = await getBrandingForTheme().catch(() => DEFAULT_BRANDING_THEME);

  return (
    <PersistentDashboardShell
      branding={branding}
      userInitials={initialsFor(session?.user?.name)}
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
