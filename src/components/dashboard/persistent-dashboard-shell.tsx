"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { BrandingTheme } from "@/lib/branding/theme";
import {
  canAccessDashboardPath,
  resolveActiveNavHref,
  type SidebarAccessProfile,
} from "@/lib/navigation/rbac-navigation";
import { DashboardShell, DashboardShellContext } from "@/components/dashboard/dashboard-shell";

export function PersistentDashboardShell({
  branding,
  userInitials,
  access,
  children,
}: {
  branding: BrandingTheme;
  userInitials: string;
  access: SidebarAccessProfile | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname() ?? "/dashboard";
  const router = useRouter();
  const activeHref = resolveActiveNavHref(pathname);
  const allowed = canAccessDashboardPath(pathname, access);

  useEffect(() => {
    if (!allowed) {
      router.replace("/dashboard");
    }
  }, [allowed, router]);

  return (
    <DashboardShell
      branding={branding}
      activeHref={activeHref}
      userInitials={userInitials}
      access={access}
    >
      <DashboardShellContext.Provider value={true}>
        {allowed ? children : null}
      </DashboardShellContext.Provider>
    </DashboardShell>
  );
}
