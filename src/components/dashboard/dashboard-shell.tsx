"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { BrandingTheme } from "@/lib/branding/theme";
import { brandingThemeCss, googleFontsHref } from "@/lib/branding/theme";

type NavItem = {
  label: string;
  href: string;
  isNextRoute?: boolean;
};

type NavGroup = {
  id: string;
  label: string;
  items: NavItem[];
};

const NAV_GROUPS: NavGroup[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    items: [{ label: "Overview Dashboard", href: "/dashboard" }],
  },
  {
    id: "hotel-management",
    label: "Hotel Management",
    items: [
      { label: "Hotels / Organisations", href: "/dashboard/hotels-organisations", isNextRoute: true },
      { label: "Room Categories", href: "/dashboard/room-categories" },
      { label: "Room Pricing", href: "/dashboard/room-pricing" },
      { label: "Room Inventory", href: "/dashboard/room-inventory" },
      { label: "Room Availability", href: "/dashboard/room-availability" },
      { label: "Room Assets & Amenities", href: "/dashboard/room-assets-amenities" },
      { label: "Service Manager Assignments", href: "/dashboard/service-manager-assignments" },
    ],
  },
  {
    id: "reservations",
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
    id: "ota",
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
    id: "room-operations",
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
    id: "payments",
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
    id: "users",
    label: "Users & Access",
    items: [
      { label: "All Users", href: "/dashboard/all-users" },
      { label: "Roles & Permissions", href: "/dashboard/roles-permissions" },
    ],
  },
  {
    id: "reports",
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
  {
    id: "settings",
    label: "Settings",
    items: [
      { label: "Hotel Settings", href: "/dashboard/hotel-settings" },
      { label: "Payment Configuration", href: "/dashboard/payment-config" },
      { label: "GST Configuration", href: "/dashboard/gst-config" },
      { label: "Invoice Settings", href: "/dashboard/invoice-settings" },
      { label: "Audit Logs", href: "/dashboard/audit-logs" },
    ],
  },
];

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      className={`h-4 w-4 text-on-surface-muted transition-transform duration-150 ${open ? "rotate-90" : ""}`}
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
  );
}

function GroupIcon({ id, active }: { id: string; active: boolean }) {
  const color = active ? "text-primary" : "text-on-surface-muted";
  const cls = `h-4 w-4 ${color}`;
  switch (id) {
    case "dashboard":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <rect width="7" height="9" x="3" y="3" rx="1" />
          <rect width="7" height="5" x="14" y="3" rx="1" />
          <rect width="7" height="9" x="14" y="12" rx="1" />
          <rect width="7" height="5" x="3" y="16" rx="1" />
        </svg>
      );
    case "hotel-management":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
          <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
          <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
          <path d="M10 6h4" />
          <path d="M10 10h4" />
          <path d="M10 14h4" />
          <path d="M10 18h4" />
        </svg>
      );
    default:
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
        </svg>
      );
  }
}

export function DashboardShell({
  branding,
  activeGroupId,
  activeHref,
  userInitials,
  children,
}: {
  branding: BrandingTheme;
  activeGroupId: string;
  activeHref: string;
  userInitials: string;
  children: React.ReactNode;
}) {
  const [openGroupId, setOpenGroupId] = useState<string | null>(activeGroupId);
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

  const firstGroups = NAV_GROUPS.slice(0, 8);
  const settingsGroup = NAV_GROUPS[8];

  function renderGroup(group: NavGroup) {
    const isOpen = openGroupId === group.id;
    const isActiveGroup = activeGroupId === group.id;
    return (
      <div key={group.id} className="nav-group" data-open={isOpen ? "true" : "false"}>
        <button
          type="button"
          onClick={() => setOpenGroupId((prev) => (prev === group.id ? null : group.id))}
          aria-expanded={isOpen}
          className="nav-group-toggle flex w-full items-center justify-between rounded-control px-3 py-2 text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none"
        >
          <span className="flex items-center gap-3">
            <GroupIcon id={group.id} active={isActiveGroup} />
            <span className="text-[13px] leading-[18px] font-medium">{group.label}</span>
          </span>
          <ChevronIcon open={isOpen} />
        </button>
        {isOpen ? (
          <div className="mt-1 flex flex-col gap-1 pl-7">
            {group.items.map((item) => {
              const isActive = item.href === activeHref;
              const cls = isActive
                ? "flex items-center rounded-control bg-primary-container px-3 py-2 text-xs font-medium text-primary whitespace-nowrap"
                : "flex items-center rounded-control px-3 py-1.5 text-xs text-on-surface-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface";
              return item.isNextRoute ? (
                <Link key={item.href} href={item.href} className={cls}>
                  {item.label}
                </Link>
              ) : (
                <a key={item.href} href={item.href} className={cls}>
                  {item.label}
                </a>
              );
            })}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <>
      <link rel="stylesheet" href={googleFontsHref(branding.fontFamily)} />
      <style id="vconvention-branding">{brandingThemeCss(branding)}</style>

      <div className="flex min-h-screen bg-surface text-on-surface">
        <aside className="flex min-h-screen w-[260px] shrink-0 flex-col border-r border-border bg-surface-card">
          <div className="flex h-16 shrink-0 items-center border-b border-border px-6">
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/dashboard" className="flex items-center gap-2 rounded-sm">
              {branding.logoUrl ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={branding.logoUrl}
                    alt={branding.companyName}
                    className="h-8 w-auto max-w-[160px] object-contain"
                  />
                  <span className="sr-only">{branding.companyName}</span>
                </>
              ) : (
                <span className="text-[18px] leading-6 font-semibold tracking-tight text-on-surface">
                  {branding.companyName}
                </span>
              )}
            </a>
          </div>

          <nav aria-label="Main Navigation" className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4">
            {firstGroups.map(renderGroup)}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/dashboard/branding"
              className="flex w-full items-center gap-3 rounded-control px-3 py-2 text-[13px] leading-[18px] font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted"
            >
              <svg
                className="h-4 w-4 text-on-surface-muted"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
                <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
                <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
                <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
                <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
              </svg>
              <span>Branding</span>
            </a>
            {renderGroup(settingsGroup)}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header
            ref={headerRef}
            className="sticky top-0 z-20 flex h-16 items-center justify-end gap-3 border-b border-border bg-surface-card px-6"
          >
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
          </header>

          {children}
        </div>
      </div>
    </>
  );
}
