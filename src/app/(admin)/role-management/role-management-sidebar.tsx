"use client";

import type { BrandingTheme } from "@/lib/branding/theme";
import { AdminSidebar } from "@/components/dashboard/admin-sidebar";

type RoleManagementSidebarProps = {
  activePage: "users" | "list" | "editor";
  branding: BrandingTheme;
};

export function RoleManagementSidebar({ activePage, branding }: RoleManagementSidebarProps) {
  const activeHref =
    activePage === "users" ? "/dashboard/all-users" : "/dashboard/roles-permissions";

  return (
    <AdminSidebar
      activeHref={activeHref}
      companyName={branding.companyName}
      logoUrl={branding.logoUrl}
    />
  );
}
