import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import type { BrandingTheme } from "@/lib/branding/theme";

type RoleManagementShellProps = {
  activeHref: string;
  branding: BrandingTheme;
  children: React.ReactNode;
};

export function RoleManagementShell({ activeHref, branding, children }: RoleManagementShellProps) {
  return (
    <DashboardShell branding={branding} activeHref={activeHref} userInitials="SA">
      {children}
    </DashboardShell>
  );
}
