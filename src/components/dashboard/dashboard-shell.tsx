"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { BrandingTheme } from "@/lib/branding/theme";
import { brandingThemeCss, googleFontsHref } from "@/lib/branding/theme";
import type { SidebarAccessProfile } from "@/lib/navigation/rbac-navigation";
import { AdminHeader } from "@/components/dashboard/admin-header";
import { AdminSidebar } from "@/components/dashboard/admin-sidebar";

export const DashboardShellContext = createContext(false);

export function DashboardShell({
  branding,
  activeHref,
  userInitials,
  access,
  children,
}: {
  branding: BrandingTheme;
  activeGroupId?: string;
  activeHref: string;
  userInitials: string;
  access?: SidebarAccessProfile | null;
  children: React.ReactNode;
}) {
  const isNestedInShell = useContext(DashboardShellContext);
  if (isNestedInShell) {
    return <>{children}</>;
  }

  return (
    <DashboardShellFrame
      branding={branding}
      activeHref={activeHref}
      userInitials={userInitials}
      access={access}
    >
      {children}
    </DashboardShellFrame>
  );
}

function DashboardShellFrame({
  branding,
  activeHref,
  userInitials,
  access,
  children,
}: {
  branding: BrandingTheme;
  activeHref: string;
  userInitials: string;
  access?: SidebarAccessProfile | null;
  children: React.ReactNode;
}) {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileSidebarOpen(false);
      }
    }
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  return (
    <>
      <link rel="stylesheet" href={googleFontsHref(branding.fontFamily)} />
      <style id="vconvention-branding">{brandingThemeCss(branding)}</style>

      <div className="flex w-full min-h-screen bg-surface text-on-surface overflow-x-clip">
        <AdminSidebar
          activeHref={activeHref}
          companyName={branding.companyName}
          logoUrl={branding.logoUrl}
          mobileOpen={mobileSidebarOpen}
          onMobileClose={() => setMobileSidebarOpen(false)}
          access={access}
        />

        <div className="flex w-full min-w-0 flex-1 flex-col">
          <AdminHeader
            activeHref={activeHref}
            userInitials={userInitials}
            onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          />

          {children}
        </div>
      </div>
    </>
  );
}
