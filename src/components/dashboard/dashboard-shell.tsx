"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { BrandingTheme } from "@/lib/branding/theme";
import { brandingThemeCss, googleFontsHref } from "@/lib/branding/theme";
import { AdminSidebar } from "@/components/dashboard/admin-sidebar";

export const DashboardShellContext = createContext(false);

export function DashboardShell({
  branding,
  activeHref,
  userInitials,
  children,
}: {
  branding: BrandingTheme;
  activeGroupId?: string;
  activeHref: string;
  userInitials: string;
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
    >
      {children}
    </DashboardShellFrame>
  );
}

function DashboardShellFrame({
  branding,
  activeHref,
  userInitials,
  children,
}: {
  branding: BrandingTheme;
  activeHref: string;
  userInitials: string;
  children: React.ReactNode;
}) {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const headerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setNotifOpen(false);
        setProfileOpen(false);
        setMobileSidebarOpen(false);
      }
    }
    document.addEventListener("click", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("click", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  async function handleLogout() {
    try {
      await fetch("/api/auth/sign-out", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
    } finally {
      window.location.assign("/login");
    }
  }

  return (
    <>
      <link rel="stylesheet" href={googleFontsHref(branding.fontFamily)} />
      <style id="vconvention-branding">{brandingThemeCss(branding)}</style>

      <div className="flex min-h-screen bg-surface text-on-surface">
        <AdminSidebar
          activeHref={activeHref}
          companyName={branding.companyName}
          logoUrl={branding.logoUrl}
          mobileOpen={mobileSidebarOpen}
          onMobileClose={() => setMobileSidebarOpen(false)}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <header
            ref={headerRef}
            className="sticky top-0 z-20 flex h-16 items-center justify-between lg:justify-end gap-3 border-b border-border bg-surface-card px-6"
          >
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileSidebarOpen(true)}
              className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-control bg-surface-card text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="4" x2="20" y1="12" y2="12" />
                <line x1="4" x2="20" y1="6" y2="6" />
                <line x1="4" x2="20" y1="18" y2="18" />
              </svg>
            </button>

            <div className="flex items-center gap-3">
              <div className="relative">
                <button
                  type="button"
                  aria-label="Notifications"
                  aria-expanded={notifOpen}
                  onClick={() => {
                    setProfileOpen(false);
                    setNotifOpen((prev) => !prev);
                  }}
                  className="relative inline-flex h-10 w-10 items-center justify-center rounded-control bg-surface-card text-on-surface-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface"
                >
                  <svg
                    className="h-5 w-5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                  </svg>
                  <span className="absolute top-1.5 right-1.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none font-medium text-on-primary">
                    4
                  </span>
                </button>
                {notifOpen ? (
                  <div className="absolute right-0 z-30 mt-2 w-80 overflow-hidden rounded-card border border-border bg-surface-card shadow-sm">
                    <div className="flex items-center justify-between border-b border-border px-4 py-3">
                      <span className="text-[15px] font-medium text-on-surface">Notifications</span>
                      <span className="text-xs text-primary">4 unread</span>
                    </div>
                    <ul className="divide-y divide-border">
                      <li>
                        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                        <a href="/dashboard/all-reservations" className="block px-4 py-3 hover:bg-surface">
                          <p className="text-[13px] font-medium text-on-surface">New Booking #VC-9486</p>
                          <p className="mt-0.5 text-xs text-on-surface-muted">Deluxe booked via Booking.com • 4m ago</p>
                        </a>
                      </li>
                      <li>
                        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                        <a href="/dashboard/payment-transactions" className="block px-4 py-3 hover:bg-surface">
                          <p className="text-[13px] font-medium text-on-surface">UPI Payment Settled</p>
                          <p className="mt-0.5 text-xs text-on-surface-muted">₹14,800 received for #VC-9482 • 18m ago</p>
                        </a>
                      </li>
                    </ul>
                  </div>
                ) : null}
              </div>

              <div className="relative">
                <button
                  type="button"
                  aria-label="User profile menu"
                  aria-expanded={profileOpen}
                  onClick={() => {
                    setNotifOpen(false);
                    setProfileOpen((prev) => !prev);
                  }}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-primary-container text-[13px] font-medium text-primary hover:border-primary/40"
                >
                  {userInitials}
                </button>
                {profileOpen ? (
                  <div className="absolute right-0 z-30 mt-2 w-48 rounded-card border border-border bg-surface-card py-1 shadow-sm">
                    {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                    <a
                      href="/dashboard/hotel-settings"
                      className="flex items-center gap-2 px-4 py-2 text-sm text-on-surface hover:bg-surface-muted"
                    >
                      Hotel Settings
                    </a>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-error hover:bg-error-container/40"
                    >
                      Logout
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </header>

          {children}
        </div>
      </div>
    </>
  );
}
