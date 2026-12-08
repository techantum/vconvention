import { brandingThemeCss, googleFontsHref } from "@/lib/branding/theme";
import type { BrandingTheme } from "@/lib/branding/theme";
import { RoleManagementHeader } from "./role-management-header";
import { RoleManagementSidebar } from "./role-management-sidebar";

type RoleManagementShellProps = {
  activeHref: string;
  branding: BrandingTheme;
  children: React.ReactNode;
};

export function RoleManagementShell({ activeHref, branding, children }: RoleManagementShellProps) {
  return (
    <>
      <link rel="stylesheet" href={googleFontsHref(branding.fontFamily)} />
      <style dangerouslySetInnerHTML={{ __html: brandingThemeCss(branding) }} />
      <div className="flex min-h-screen bg-surface">
        <RoleManagementSidebar activeHref={activeHref} branding={branding} />

        <div className="flex min-w-0 flex-1 flex-col">
          <RoleManagementHeader />
          {children}
        </div>
      </div>
    </>
  );
}
