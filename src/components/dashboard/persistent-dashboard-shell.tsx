"use client";

import { usePathname } from "next/navigation";
import type { BrandingTheme } from "@/lib/branding/theme";
import { resolveActiveNavHref } from "@/lib/navigation/rbac-navigation";
import { DashboardShell, DashboardShellContext } from "@/components/dashboard/dashboard-shell";

export function PersistentDashboardShell({
  branding,
  userInitials,
  children,
}: {
  branding: BrandingTheme;
  userInitials: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname() ?? "/dashboard";
  const activeHref = resolveActiveNavHref(pathname);

  return (
    <DashboardShell
      branding={branding}
      activeHref={activeHref}
      userInitials={userInitials}
    >
      <DashboardShellContext.Provider value={true}>
        {children}
      </DashboardShellContext.Provider>
    </DashboardShell>
  );
}
