import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import type { BrandingTheme } from "@/lib/branding/theme";

type RoleManagementShellProps = {
  activeHref: string;
  branding: BrandingTheme;
  userInitials?: string;
  children: React.ReactNode;
};

export function getUserInitials(name?: string | null, email?: string | null): string {
  const source = (name || email || "").trim();
  if (!source) return "U";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function RoleManagementShell({
  activeHref,
  branding,
  userInitials = "U",
  children,
}: RoleManagementShellProps) {
  return (
    <DashboardShell branding={branding} activeHref={activeHref} userInitials={userInitials}>
      {children}
    </DashboardShell>
  );
}
