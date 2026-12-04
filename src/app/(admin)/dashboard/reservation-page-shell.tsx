import { requirePageSession } from "@/lib/auth/session";
import { getBrandingForThemeOrDefault } from "@/server/services/branding-service";
import { RoleManagementShell } from "@/app/(admin)/role-management/role-management-shell";
import { LucideIconLoader } from "./lucide-icon-loader";

type ReservationPageShellProps = {
  activeHref: string;
  children: React.ReactNode;
};

export async function ReservationPageShell({ activeHref, children }: ReservationPageShellProps) {
  await requirePageSession();
  const branding = await getBrandingForThemeOrDefault();

  return (
    <RoleManagementShell activeHref={activeHref} branding={branding}>
      <LucideIconLoader />
      {children}
    </RoleManagementShell>
  );
}
