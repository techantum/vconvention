"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  filterAllNavigationByAccess,
  findGroupIdForHref,
  resolveActiveNavHref,
  type SidebarAccessProfile,
} from "@/lib/navigation/rbac-navigation";
import type { IconName, NavigationGroup } from "@/lib/navigation/role-management-navigation";

export type AdminSidebarProps = {
  activeHref?: string;
  companyName?: string;
  logoUrl?: string | null;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
  access?: SidebarAccessProfile | null;
};

const COLLAPSE_STORAGE_KEY = "vconvention-admin-sidebar-collapsed";
const COLLAPSE_CHANGE_EVENT = "vconvention-admin-sidebar-collapse-change";
const DENIED_ACCESS: SidebarAccessProfile = { isSuperAdmin: false, permissions: [] };

function subscribeSidebarCollapsed(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onChange = () => callback();
  window.addEventListener("storage", onChange);
  window.addEventListener(COLLAPSE_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(COLLAPSE_CHANGE_EVENT, onChange);
  };
}

function getSidebarCollapsedSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(COLLAPSE_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function getSidebarCollapsedServerSnapshot(): boolean {
  return false;
}

function setSidebarCollapsed(next: boolean) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(COLLAPSE_STORAGE_KEY, next ? "true" : "false");
  } catch {
    // Ignore storage quota / privacy errors
  }
  window.dispatchEvent(new Event(COLLAPSE_CHANGE_EVENT));
}

async function fetchClientAccess(): Promise<SidebarAccessProfile> {
  const response = await fetch("/api/me", {
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Unable to load navigation permissions.");
  const body = (await response.json()) as {
    ok?: boolean;
    data?: {
      isSuperAdmin?: boolean;
      permissions?: string[];
    };
  };

  if (!body.ok || !body.data) throw new Error("Navigation permissions response is invalid.");
  return {
    isSuperAdmin: Boolean(body.data.isSuperAdmin),
    permissions: Array.isArray(body.data.permissions) ? body.data.permissions : [],
  };
}

export function AdminSidebar({
  activeHref,
  companyName = "VCONVENTION",
  logoUrl = null,
  mobileOpen = false,
  onMobileClose,
  access: providedAccess,
}: AdminSidebarProps) {
  const pathname = usePathname();
  const resolvedHref = resolveActiveNavHref(activeHref ?? pathname ?? "/dashboard");

  const [logoError, setLogoError] = useState(false);
  const collapsed = useSyncExternalStore(
    subscribeSidebarCollapsed,
    getSidebarCollapsedSnapshot,
    getSidebarCollapsedServerSnapshot,
  );
  const [clientAccess, setClientAccess] = useState<SidebarAccessProfile | null>(
    () => providedAccess ?? null,
  );
  const [accessError, setAccessError] = useState(false);

  useEffect(() => {
    if (providedAccess !== undefined) return;
    let mounted = true;
    let latestRequest = 0;
    const refreshAccess = () => {
      const requestId = ++latestRequest;
      void fetchClientAccess()
        .then((profile) => {
          if (mounted && requestId === latestRequest) {
            setAccessError(false);
            setClientAccess(profile);
          }
        })
        .catch((error: unknown) => {
          console.error("Failed to refresh dashboard permissions.", error);
          if (mounted && requestId === latestRequest) {
            setAccessError(true);
            setClientAccess({ isSuperAdmin: false, permissions: [] });
          }
        });
    };
    refreshAccess();
    window.addEventListener("focus", refreshAccess);
    return () => {
      mounted = false;
      window.removeEventListener("focus", refreshAccess);
    };
  }, [pathname, providedAccess]);

  const effectiveAccess =
    providedAccess !== undefined ? (providedAccess ?? DENIED_ACCESS) : clientAccess;

  const { groups, standalone, settingsGroup } = useMemo(
    () => filterAllNavigationByAccess(effectiveAccess),
    [effectiveAccess],
  );

  const activeGroupId = useMemo(
    () => findGroupIdForHref(resolvedHref, groups, settingsGroup),
    [resolvedHref, groups, settingsGroup],
  );

  const [manualToggle, setManualToggle] = useState<{
    href: string;
    groupId: string | null;
  } | null>(null);

  const openGroupId =
    manualToggle && manualToggle.href === resolvedHref ? manualToggle.groupId : activeGroupId;

  const brandName = companyName?.trim() || "VCONVENTION";

  function renderGroup(group: NavigationGroup) {
    const isOpen = openGroupId === group.id;
    const hasActiveChild = group.items.some((item) => item.href === resolvedHref);
    const itemsId = `admin-nav-group-${group.id}`;

    return (
      <div key={group.id} className="nav-group" data-open={isOpen ? "true" : "false"}>
        <button
          type="button"
          title={collapsed ? group.label : undefined}
          onClick={() => {
            if (collapsed) {
              setSidebarCollapsed(false);
              setManualToggle({
                href: resolvedHref,
                groupId: group.id,
              });
              return;
            }
            setManualToggle({
              href: resolvedHref,
              groupId: openGroupId === group.id ? null : group.id,
            });
          }}
          aria-expanded={!collapsed && isOpen}
          aria-controls={itemsId}
          className={`nav-group-toggle w-full flex items-center px-gutter-md py-gutter-sm rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 transition-colors duration-state-change ${
            collapsed
              ? hasActiveChild
                ? "lg:justify-center lg:px-0 bg-primary-container text-primary lg:bg-primary-container"
                : "lg:justify-center lg:px-0 text-on-surface hover:bg-surface-muted"
              : "justify-between text-on-surface hover:bg-surface-muted"
          }`}
        >
          <span className="flex items-center gap-gutter-md min-w-0">
            <SidebarIcon
              name={group.icon}
              className={`w-4 h-4 shrink-0 ${
                hasActiveChild || isOpen ? "text-primary" : "text-on-surface-muted"
              }`}
            />
            <span
              data-design-text-token="label-md"
              className={`font-label text-label-md truncate ${collapsed ? "lg:hidden" : ""}`}
            >
              {group.label}
            </span>
          </span>
          <svg
            className={`w-4 h-4 text-on-surface-muted shrink-0 ${collapsed ? "lg:hidden" : ""}`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {isOpen ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
          </svg>
        </button>

        <div
          id={itemsId}
          className={`nav-group-items mt-gutter-xs pl-6 flex flex-col gap-gutter-xs ${
            isOpen ? (collapsed ? "lg:hidden" : "") : "hidden"
          }`}
        >
          {group.items.map((item) => {
            const isActive = item.href === resolvedHref;
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                aria-current={isActive ? "page" : undefined}
                onClick={onMobileClose}
                className={
                  isActive
                    ? "flex items-center min-w-0 px-gutter-md py-gutter-sm rounded-control bg-primary-container text-primary transition-colors duration-state-change"
                    : "flex items-center min-w-0 px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted transition-colors duration-state-change"
                }
              >
                <span
                  data-design-text-token="supporting-sm"
                  className={
                    isActive
                      ? "font-label text-supporting-sm font-medium leading-snug"
                      : "font-supporting text-supporting-sm leading-snug"
                  }
                >
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <>
      {mobileOpen && onMobileClose ? (
        <div
          id="mobile-sidebar-backdrop"
          onClick={onMobileClose}
          className="fixed inset-0 z-30 bg-on-surface/40 lg:hidden"
        />
      ) : null}

      <aside
        id="app-sidebar"
        data-collapsed={collapsed ? "true" : "false"}
        className={`fixed inset-y-0 left-0 z-40 h-screen w-[260px] shrink-0 bg-surface-card border-r border-border flex flex-col transform transition-[transform,width] duration-200 lg:sticky lg:top-0 lg:self-start lg:translate-x-0 ${
          collapsed ? "lg:w-[72px]" : "lg:w-[260px]"
        } ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div
          className={`relative h-16 flex items-center border-b border-border shrink-0 ${
            collapsed
              ? "px-3 justify-between lg:px-0 lg:justify-center"
              : "px-3 justify-center"
          }`}
        >
          <Link
            href="/dashboard"
            prefetch={false}
            onClick={onMobileClose}
            className={`flex h-full w-full items-center justify-center min-w-0 px-9 py-1.5 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
              collapsed ? "lg:hidden" : ""
            }`}
          >
            {logoUrl && !logoError ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={logoUrl}
                  alt={brandName}
                  onError={() => setLogoError(true)}
                  className="h-full w-full object-contain"
                />
                <span className="sr-only">{brandName}</span>
              </>
            ) : (
              <span
                data-design-text-token="section-heading"
                className="font-section text-section-heading tracking-tight text-on-surface truncate"
              >
                {brandName}
              </span>
            )}
          </Link>

          <button
            type="button"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setSidebarCollapsed(!collapsed)}
            className={`hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-control text-on-surface-muted hover:bg-surface-muted hover:text-on-surface shrink-0 transition-colors cursor-pointer ${
              collapsed ? "" : "lg:absolute lg:right-2 lg:top-1/2 lg:-translate-y-1/2"
            }`}
          >
            <svg
              className="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect width="18" height="18" x="3" y="3" rx="2" />
              <path d="M9 3v18" />
              {collapsed ? <path d="m14 9 3 3-3 3" /> : <path d="m16 15-3-3 3-3" />}
            </svg>
          </button>

          {onMobileClose ? (
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={onMobileClose}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-control text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
            >
              <svg
                className="w-5 h-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          ) : null}
        </div>

        <nav
          aria-label="Main Navigation"
          className={`flex-1 overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden py-gutter-lg flex flex-col gap-gutter-xs ${
            collapsed ? "px-gutter-md lg:px-2" : "px-gutter-md"
          }`}
        >
          {accessError ? (
            <p role="alert" className="px-gutter-md py-gutter-sm text-xs text-on-error-container">
              Unable to refresh navigation permissions.
            </p>
          ) : null}
          {effectiveAccess === null ? (
            <p role="status" className="px-gutter-md py-gutter-sm text-xs text-on-surface-muted">
              Loading navigation permissions...
            </p>
          ) : (
            <>
              {groups.map(renderGroup)}

              {standalone.map((item) => {
                const isActive = item.href === resolvedHref;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={false}
                    title={collapsed ? item.label : undefined}
                    aria-current={isActive ? "page" : undefined}
                    onClick={onMobileClose}
                    className={`${
                      isActive
                        ? "w-full flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded-control bg-primary-container text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 transition-colors duration-state-change"
                        : "w-full flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 transition-colors duration-state-change"
                    } ${collapsed ? "lg:justify-center lg:px-0" : ""}`}
                  >
                    <SidebarIcon
                      name={item.icon}
                      className={`w-4 h-4 shrink-0 ${isActive ? "text-primary" : "text-on-surface-muted"}`}
                    />
                    <span
                      data-design-text-token="label-md"
                      className={`font-label text-label-md truncate ${collapsed ? "lg:hidden" : ""}`}
                    >
                      {item.label}
                    </span>
                  </Link>
                );
              })}

              {settingsGroup ? renderGroup(settingsGroup) : null}
            </>
          )}
        </nav>
      </aside>
    </>
  );
}

function SidebarIcon({ name, className }: { name: IconName; className: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      {name === "dashboard" ? (
        <>
          <rect width="7" height="9" x="3" y="3" rx="1" />
          <rect width="7" height="5" x="14" y="3" rx="1" />
          <rect width="7" height="9" x="14" y="12" rx="1" />
          <rect width="7" height="5" x="3" y="16" rx="1" />
        </>
      ) : name === "hotel" ? (
        <>
          <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
          <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
          <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
          <path d="M10 6h4" />
          <path d="M10 10h4" />
          <path d="M10 14h4" />
          <path d="M10 18h4" />
        </>
      ) : name === "calendar" ? (
        <>
          <path d="M8 2v4" />
          <path d="M16 2v4" />
          <rect width="18" height="18" x="3" y="4" rx="2" />
          <path d="M3 10h18" />
        </>
      ) : name === "globe" ? (
        <>
          <circle cx="12" cy="12" r="10" />
          <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
          <path d="M2 12h20" />
        </>
      ) : name === "clipboard" ? (
        <>
          <rect width="8" height="4" x="8" y="2" rx="1" ry="1" />
          <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
          <path d="m9 14 2 2 4-4" />
        </>
      ) : name === "card" ? (
        <>
          <rect width="20" height="14" x="2" y="5" rx="2" />
          <line x1="2" x2="22" y1="10" y2="10" />
        </>
      ) : name === "users" ? (
        <>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </>
      ) : name === "chart" ? (
        <>
          <path d="M3 3v18h18" />
          <path d="M18 17V9" />
          <path d="M13 17V5" />
          <path d="M8 17v-3" />
        </>
      ) : name === "palette" ? (
        <>
          <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
          <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
          <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
          <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
          <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
        </>
      ) : (
        <>
          <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
          <circle cx="12" cy="12" r="3" />
        </>
      )}
    </svg>
  );
}
