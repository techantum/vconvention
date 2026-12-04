"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import type { BrandingTheme } from "@/lib/branding/theme";

type RoleManagementSidebarProps = {
  activePage: "list" | "editor";
  branding: BrandingTheme;
};

type IconName =
  | "dashboard"
  | "hotel"
  | "calendar"
  | "globe"
  | "clipboard"
  | "card"
  | "users"
  | "chart"
  | "settings"
  | "palette";

type NavigationGroup = {
  id: string;
  label: string;
  icon: IconName;
  items: { label: string; href: string }[];
};

const navigationGroups: NavigationGroup[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: "dashboard",
    items: [{ label: "Overview Dashboard", href: "/dashboard" }],
  },
  {
    id: "hotel-management",
    label: "Hotel Management",
    icon: "hotel",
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
    id: "reservations",
    label: "Reservations",
    icon: "calendar",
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
    id: "channel-partners",
    label: "Channel Partners / OTA",
    icon: "globe",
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
    icon: "clipboard",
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
    icon: "card",
    items: [
      { label: "Payment Transactions", href: "/dashboard/payment-transactions" },
      { label: "EDC Payments", href: "/dashboard/edc-payments" },
      { label: "Cash Collections", href: "/dashboard/cash-collections" },
      { label: "Invoices", href: "/dashboard/invoices" },
      { label: "Outstanding Payments", href: "/dashboard/outstanding-payments" },
    ],
  },
  {
    id: "users-access",
    label: "Users & Access",
    icon: "users",
    items: [
      { label: "All Users", href: "/dashboard/all-users" },
      { label: "Roles & Permissions", href: "/dashboard/roles-permissions" },
    ],
  },
  {
    id: "reports",
    label: "Reports & Analytics",
    icon: "chart",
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

const settingsNavigationGroup: NavigationGroup = {
  id: "settings",
  label: "Settings",
  icon: "settings",
  items: [
    { label: "Hotel Settings", href: "/dashboard/hotel-settings" },
    { label: "Payment Configuration", href: "/dashboard/payment-config" },
    { label: "GST Configuration", href: "/dashboard/gst-config" },
    { label: "Invoice Settings", href: "/dashboard/invoice-settings" },
    { label: "Audit Logs", href: "/dashboard/audit-logs" },
  ],
};

const navItemClassName =
  "flex items-center rounded-control px-3 py-1.5 text-xs leading-4 text-on-surface-muted transition-colors hover:bg-surface-muted hover:text-on-surface";

export function RoleManagementSidebar({ activePage, branding }: RoleManagementSidebarProps) {
  const [openGroup, setOpenGroup] = useState("users-access");
  const renderGroup = (group: NavigationGroup) => {
    const isOpen = openGroup === group.id;
    const itemsId = `nav-group-${group.id}`;

    return (
      <div key={group.id}>
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={itemsId}
          className="flex w-full items-center justify-between rounded-control px-3 py-2 text-on-surface transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          onClick={() => setOpenGroup(isOpen ? "" : group.id)}
        >
          <span className="flex items-center gap-3 text-[13px] leading-[18px]">
            <NavigationIcon
              name={group.icon}
              className={`size-4 ${isOpen ? "text-primary" : "text-on-surface-muted"}`}
            />
            {group.label}
          </span>
          <svg
            aria-hidden="true"
            className={`size-4 text-on-surface-muted transition-transform ${isOpen ? "rotate-90" : ""}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="m9 18 6-6-6-6" />
          </svg>
        </button>
        <div id={itemsId} className={`${isOpen ? "flex" : "hidden"} mt-1 flex-col gap-1 pl-7`}>
          {group.items.map((item) => {
            const isActive =
              group.id === "users-access" &&
              item.href === "/dashboard/roles-permissions" &&
              (activePage === "list" || activePage === "editor");

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`${navItemClassName} ${
                  isActive ? "bg-primary-container font-medium text-primary" : ""
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <aside className="hidden w-[260px] shrink-0 flex-col border-r border-border bg-surface-card md:flex">
      <div className="flex h-16 shrink-0 items-center border-b border-border px-6">
        <Link
          href="/dashboard"
          className="rounded-sm text-lg font-semibold tracking-tight text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          {branding.logoUrl ? (
            <>
              <Image
                src={branding.logoUrl}
                alt={branding.companyName}
                width={160}
                height={32}
                unoptimized
                className="h-8 max-w-[160px] object-contain"
              />
              <span className="sr-only">{branding.companyName}</span>
            </>
          ) : (
            branding.companyName
          )}
        </Link>
      </div>
      <nav
        aria-label="Main Navigation"
        className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4"
      >
        {navigationGroups.map(renderGroup)}
        <Link
          href="/dashboard/branding"
          className="flex items-center gap-3 rounded-control px-3 py-2 text-[13px] leading-[18px] text-on-surface transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          <NavigationIcon name="palette" className="size-4 text-on-surface-muted" />
          Branding
        </Link>
        {renderGroup(settingsNavigationGroup)}
      </nav>
    </aside>
  );
}

function NavigationIcon({ name, className }: { name: IconName; className: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
      viewBox="0 0 24 24"
    >
      {name === "dashboard" ? (
        <>
          <rect x="3" y="3" width="8" height="8" rx="1" />
          <rect x="13" y="3" width="8" height="5" rx="1" />
          <rect x="13" y="10" width="8" height="11" rx="1" />
          <rect x="3" y="13" width="8" height="8" rx="1" />
        </>
      ) : name === "hotel" ? (
        <path d="M3 21h18M5 21V5l7-2v18M19 21V9l-7-2M9 7h.01M9 11h.01M9 15h.01M16 12h.01M16 16h.01" />
      ) : name === "calendar" ? (
        <>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M16 3v4M8 3v4M3 10h18" />
        </>
      ) : name === "globe" ? (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
        </>
      ) : name === "clipboard" ? (
        <>
          <rect x="5" y="4" width="14" height="17" rx="2" />
          <path d="M9 4.5V3h6v1.5M9 10h6M9 14h6M9 18h3" />
        </>
      ) : name === "card" ? (
        <>
          <rect x="2.5" y="5" width="19" height="14" rx="2" />
          <path d="M2.5 10h19M6 15h3" />
        </>
      ) : name === "users" ? (
        <>
          <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        </>
      ) : name === "chart" ? (
        <>
          <path d="M3 3v18h18" />
          <path d="m19 9-5 5-4-4-5 5" />
        </>
      ) : name === "settings" ? (
        <>
          <circle cx="12" cy="12" r="3" />
          <path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.8 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.8-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.8-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.8 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z" />
        </>
      ) : (
        <>
          <path d="M12 3a9 9 0 1 0 0 18h1.5a2 2 0 0 0 1.8-2.8 2 2 0 0 1 1.8-2.8H19a2 2 0 0 0 2-2c0-5.7-4-10.4-9-10.4Z" />
          <path d="M7.5 10h.01M11 7h.01M15 8h.01" />
        </>
      )}
    </svg>
  );
}
