"use client";

import type { BrandingTheme } from "@/lib/branding/theme";
import { AdminSidebar } from "@/components/dashboard/admin-sidebar";

type RoleManagementSidebarProps = {
  activeHref?: string;
  activePage?: "users" | "list" | "editor";
  branding: BrandingTheme;
};

export function RoleManagementSidebar({
  activeHref,
  activePage,
  branding,
}: RoleManagementSidebarProps) {
  const resolvedHref =
    activeHref ??
    (activePage === "users" ? "/dashboard/all-users" : "/dashboard/roles-permissions");

  return (
    <AdminSidebar
      activeHref={resolvedHref}
      companyName={branding.companyName}
      logoUrl={branding.logoUrl}
    />
  );
}
