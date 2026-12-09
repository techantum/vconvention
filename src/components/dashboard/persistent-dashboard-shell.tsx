"use client";

import { usePathname } from "next/navigation";
import type { BrandingTheme } from "@/lib/branding/theme";
import { DashboardShell, DashboardShellContext } from "@/components/dashboard/dashboard-shell";

const PERSISTENT_SHELL_PREFIXES = [
  "/dashboard/hotels-organisations",
  "/dashboard/room-assets-amenities",
  "/dashboard/room-inspections",
  "/dashboard/asset-checklists",
  "/dashboard/amenity-checklists",
  "/dashboard/room-readiness",
  "/dashboard/misc-charges",
  "/dashboard/add-edit-miscellaneous-charge",
  "/dashboard/schedule-edit-inspection",
  "/dashboard/room-inspection-form",
] as const;

function resolveActiveHref(pathname: string): string {
  if (pathname === "/dashboard") {
    return "/dashboard";
  }
  if (
    pathname.startsWith("/dashboard/schedule-edit-inspection") ||
    pathname.startsWith("/dashboard/room-inspection-form")
  ) {
    return "/dashboard/room-inspections";
  }
  if (pathname.startsWith("/dashboard/room-assets-amenities")) {
    return "/dashboard/room-assets-amenities";
  }
  if (pathname.startsWith("/dashboard/add-edit-miscellaneous-charge")) {
    return "/dashboard/misc-charges";
  }
  if (pathname.startsWith("/dashboard/hotels-organisations")) {
    return "/dashboard/hotels-organisations";
  }
  return pathname;
}

export function PersistentDashboardShell({
  branding,
  userInitials,
  children,
}: {
  branding: BrandingTheme;
  userInitials: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname() ?? "";
  const usesPersistentShell =
    pathname === "/dashboard" ||
    PERSISTENT_SHELL_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  if (!usesPersistentShell) {
    return <>{children}</>;
  }

  return (
    <DashboardShell
      branding={branding}
      activeHref={resolveActiveHref(pathname)}
      userInitials={userInitials}
    >
      <DashboardShellContext.Provider value={true}>
        {children}
      </DashboardShellContext.Provider>
    </DashboardShell>
  );
}
