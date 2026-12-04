import Link from "next/link";
import { brandingThemeCss, googleFontsHref } from "@/lib/branding/theme";
import type { BrandingTheme } from "@/lib/branding/theme";
import { RoleManagementSidebar } from "./role-management-sidebar";

type RoleManagementShellProps = {
  activePage: "users" | "list" | "editor";
  branding: BrandingTheme;
  children: React.ReactNode;
};

export function RoleManagementShell({ activePage, branding, children }: RoleManagementShellProps) {
  return (
    <>
      <link rel="stylesheet" href={googleFontsHref(branding.fontFamily)} />
      <style dangerouslySetInnerHTML={{ __html: brandingThemeCss(branding) }} />
      <div className="flex min-h-screen bg-surface">
        <RoleManagementSidebar activePage={activePage} branding={branding} />

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border bg-surface-card px-4 sm:px-6">
            <Link href="/dashboard" className="font-semibold text-on-surface md:hidden">
              {branding.companyName}
            </Link>
            <div className="ml-auto flex items-center gap-3">
              <button
                type="button"
                aria-label="Notifications"
                className="relative inline-flex size-10 items-center justify-center rounded-control text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
              >
                <svg
                  aria-hidden="true"
                  className="size-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"
                  />
                </svg>
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none text-on-primary"
                >
                  4
                </span>
              </button>
              <button
                type="button"
                aria-label="User profile menu"
                className="inline-flex size-10 items-center justify-center rounded-full border border-border bg-primary-container text-sm font-medium text-primary"
              >
                SA
              </button>
            </div>
          </header>
          {children}
        </div>
      </div>
    </>
  );
}
