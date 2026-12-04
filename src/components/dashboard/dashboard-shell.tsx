"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

const NAV_GROUPS = [
  {
    label: "Dashboard",
    items: [{ label: "Overview Dashboard", href: "/dashboard" }],
  },
  {
    label: "Hotel Management",
    items: [
      { label: "Hotels / Organisations", href: "/dashboard/hotels-organisations" },
      { label: "Room Categories", href: "/dashboard/room-categories" },
      { label: "Room Pricing", href: "/dashboard/room-pricing" },
      { label: "Room Inventory", href: "/dashboard/room-inventory" },
      { label: "Room Availability", href: "/dashboard/room-availability" },
      { label: "Room Assets & Amenities", href: "/dashboard/room-assets-amenities" },
      { label: "Service Manager Assignments", href: "/dashboard/service-manager-assignments" },
    ],
  },
  {
    label: "Reservations",
    items: [
      { label: "All Reservations", href: "/dashboard/all-reservations" },
      { label: "Availability Calendar", href: "/dashboard/availability-calendar" },
      { label: "Walk-In Booking", href: "/dashboard/walk-in-booking" },
      { label: "Guest Management", href: "/dashboard/guest-management" },
      { label: "Check-Ins", href: "/dashboard/check-ins" },
      { label: "Checkouts", href: "/dashboard/checkouts" },
      { label: "Stay Extensions", href: "/dashboard/stay-extensions" },
    ],
  },
  {
    label: "Channel Partners / OTA",
    items: [
      { label: "Channel Connections", href: "/dashboard/channel-connections" },
      { label: "OTA Reservations", href: "/dashboard/ota-reservations" },
      { label: "Room & Rate Mapping", href: "/dashboard/room-rate-mapping" },
      { label: "Availability Synchronisation", href: "/dashboard/availability-sync" },
      { label: "Synchronisation Monitor", href: "/dashboard/sync-monitor" },
    ],
  },
  {
    label: "Room Operations",
    items: [
      { label: "Room Inspections", href: "/dashboard/room-inspections" },
      { label: "Asset Checklists", href: "/dashboard/asset-checklists" },
      { label: "Amenity Checklists", href: "/dashboard/amenity-checklists" },
      { label: "Room Readiness", href: "/dashboard/room-readiness" },
      { label: "Miscellaneous Charges", href: "/dashboard/misc-charges" },
    ],
  },
  {
    label: "Payments & Billing",
    items: [
      { label: "Payment Transactions", href: "/dashboard/payment-transactions" },
      { label: "EDC Payments", href: "/dashboard/edc-payments" },
      { label: "Cash Collections", href: "/dashboard/cash-collections" },
      { label: "Invoices", href: "/dashboard/invoices" },
      { label: "Outstanding Payments", href: "/dashboard/outstanding-payments" },
    ],
  },
  {
    label: "Users & Access",
    items: [
      { label: "All Users", href: "/dashboard/all-users" },
      { label: "Roles & Permissions", href: "/dashboard/roles-permissions" },
    ],
  },
  {
    label: "Reports & Analytics",
    items: [
      { label: "Reservation Reports", href: "/dashboard/reservation-reports" },
      { label: "Occupancy Reports", href: "/dashboard/occupancy-reports" },
      { label: "Revenue Reports", href: "/dashboard/revenue-reports" },
      { label: "Payment Reports", href: "/dashboard/payment-reports" },
      { label: "GST Reports", href: "/dashboard/gst-reports" },
      { label: "OTA Reports", href: "/dashboard/ota-reports" },
      { label: "Inspection Reports", href: "/dashboard/inspection-reports" },
    ],
  },
];

const SETTINGS_GROUP = {
  label: "Settings",
  items: [
    { label: "Hotel Settings", href: "/dashboard/hotel-settings" },
    { label: "Payment Configuration", href: "/dashboard/payment-config" },
    { label: "GST Configuration", href: "/dashboard/gst-config" },
    { label: "Invoice Settings", href: "/dashboard/invoice-settings" },
    { label: "Audit Logs", href: "/dashboard/audit-logs" },
  ],
};

function findInitialOpenGroup(activeHref: string): string | null {
  for (const group of [...NAV_GROUPS, SETTINGS_GROUP]) {
    if (group.items.some((item) => item.href === activeHref)) {
      return group.label;
    }
  }
  return "Hotel Management";
}

type DashboardShellProps = {
  activeHref: string;
  companyName: string;
  logoUrl: string | null;
  userName?: string | null;
  children: ReactNode;
};

export function DashboardShell({
  activeHref,
  companyName,
  logoUrl,
  userName,
  children,
}: DashboardShellProps) {
  const router = useRouter();
  const [openGroup, setOpenGroup] = useState<string | null>(() => findInitialOpenGroup(activeHref));
  const [logoError, setLogoError] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const initials = (userName ?? "SA")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "SA";

  async function handleLogout() {
    await fetch("/api/auth/sign-out", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }).catch(() => undefined);
    router.push("/login");
    router.refresh();
  }

  function renderNavGroup(group: (typeof NAV_GROUPS)[number]) {
    const isOpen = openGroup === group.label;
    const hasActiveChild = group.items.some((i) => i.href === activeHref);

    return (
      <div key={group.label} className="nav-group" data-open={isOpen ? "true" : "false"}>
        <button
          type="button"
          onClick={() => setOpenGroup((cur) => (cur === group.label ? null : group.label))}
          aria-expanded={isOpen}
          className={`flex w-full items-center justify-between rounded-control px-3 py-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
            hasActiveChild
              ? "text-primary hover:bg-surface-muted"
              : "text-on-surface hover:bg-surface-muted"
          }`}
        >
          <span className="flex items-center gap-3">
            <span
              className={`h-1.5 w-1.5 rounded-full ${hasActiveChild ? "bg-primary" : "bg-current opacity-50"}`}
              aria-hidden="true"
            />
            <span className="text-[13px] font-medium">{group.label}</span>
          </span>
          <svg
            className={`h-4 w-4 text-on-surface-muted transition-transform duration-150 ${isOpen ? "rotate-90" : ""}`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>

        {isOpen ? (
          <div className="mt-1 flex flex-col gap-1 pl-7">
            {group.items.map((item) => {
              const isActive = item.href === activeHref;
              return (
                <a
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={
                    isActive
                      ? "flex items-center rounded-control bg-primary-container px-3 py-1.5 text-xs font-medium text-primary transition-colors duration-150"
                      : "flex items-center rounded-control px-3 py-1.5 text-xs text-on-surface-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface"
                  }
                >
                  <span>{item.label}</span>
                </a>
              );
            })}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-surface text-on-surface antialiased">
      {/* Sidebar */}
      <aside className="hidden min-h-screen w-[260px] shrink-0 flex-col border-r border-border bg-surface-card lg:flex">
        <div className="flex h-16 shrink-0 items-center border-b border-border px-6">
          <Link
            href="/dashboard"
            prefetch={false}
            className="flex items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            {logoUrl && !logoError ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={logoUrl}
                  alt={companyName}
                  onError={() => setLogoError(true)}
                  className="h-8 w-auto max-w-[160px] object-contain"
                />
                <span className="sr-only">{companyName}</span>
              </>
            ) : (
              <span className="text-lg font-semibold tracking-tight text-on-surface">
                {companyName || "VCONVENTION"}
              </span>
            )}
          </Link>
        </div>

        <nav aria-label="Main Navigation" className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4">
          {NAV_GROUPS.map(renderNavGroup)}

          <Link
            href="/dashboard/branding"
            prefetch={false}
            className={`flex w-full items-center gap-3 rounded-control px-3 py-2 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
              activeHref === "/dashboard/branding"
                ? "bg-primary-container text-primary"
                : "text-on-surface hover:bg-surface-muted"
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current opacity-50" aria-hidden="true" />
            <span>Branding</span>
          </Link>

          {renderNavGroup(SETTINGS_GROUP)}
        </nav>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border bg-surface-card px-6">
          <div className="flex items-center gap-3 lg:hidden">
            <a href="/dashboard" className="text-base font-semibold text-on-surface">
              {companyName || "VCONVENTION"}
            </a>
            <span className="text-border">/</span>
            <a href="/dashboard/room-inventory" className="text-xs font-medium text-primary">
              Inventory
            </a>
            <a href="/dashboard/room-availability" className="text-xs font-medium text-on-surface-muted">
              Availability
            </a>
          </div>

          <div className="ml-auto flex items-center gap-3">
            <div className="relative">
              <button
                type="button"
                aria-label="User profile menu"
                aria-expanded={profileOpen}
                onClick={() => setProfileOpen((v) => !v)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-primary-container text-xs font-semibold text-primary transition-colors duration-150 hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
              >
                {initials}
              </button>
              {profileOpen ? (
                <div className="absolute right-0 z-30 mt-2 w-48 overflow-hidden rounded-card border border-border bg-surface-card py-1 shadow-sm">
                  {userName ? (
                    <div className="border-b border-border px-4 py-2 text-xs font-medium text-on-surface-muted">
                      {userName}
                    </div>
                  ) : null}
                  <a
                    href="/dashboard/hotel-settings"
                    className="block px-4 py-2 text-sm text-on-surface hover:bg-surface-muted"
                  >
                    Hotel Settings
                  </a>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="block w-full px-4 py-2 text-left text-sm text-on-error-container hover:bg-error-container"
                  >
                    Logout
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className="flex flex-1 flex-col gap-6 p-6">{children}</main>
      </div>
    </div>
  );
}
