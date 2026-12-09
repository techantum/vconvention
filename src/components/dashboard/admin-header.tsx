"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { DashboardSnapshot } from "@/lib/dashboard/dashboard-metrics";

export type AdminHeaderProps = {
  activeHref?: string;
  userInitials: string;
  onOpenMobileSidebar?: () => void;
};

type HeaderNotification = {
  id: string;
  title: string;
  detail: string;
  href: string;
};

export function AdminHeader({
  activeHref = "/dashboard",
  userInitials,
  onOpenMobileSidebar,
}: AdminHeaderProps) {
  const router = useRouter();
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState<HeaderNotification[]>([]);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let active = true;
    async function loadNotifications() {
      try {
        const res = await fetch("/api/dashboard", {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!res.ok) return;
        const body = (await res.json()) as { ok?: boolean; data?: DashboardSnapshot };
        if (!active || !body.ok || !body.data) return;

        const items: HeaderNotification[] = [];
        for (const reservation of body.data.reservations.slice(0, 3)) {
          items.push({
            id: `res-${reservation.id}`,
            title: `${reservation.statusLabel}: ${reservation.bookingCode}`,
            detail: `${reservation.guestName} · Room ${reservation.roomNumber} (${reservation.sourceLabel})`,
            href: `/dashboard/all-reservations?reservationId=${encodeURIComponent(reservation.id)}`,
          });
        }
        const flaggedCount = body.data.inspections
          .filter((i) => ["Issues Flagged", "Damaged", "Missing"].includes(i.overallStatus))
          .reduce((sum, i) => sum + i.count, 0);
        if (flaggedCount > 0) {
          items.push({
            id: "inspections-flagged",
            title: `${flaggedCount} Flagged Room Inspection${flaggedCount === 1 ? "" : "s"}`,
            detail: "Review room readiness & checklist issues",
            href: "/dashboard/room-inspections",
          });
        }
        setNotifications(items);
      } catch {
        // Ignore transient notification fetch errors
      }
    }
    void loadNotifications();
    return () => {
      active = false;
    };
  }, [activeHref]);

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
      router.replace("/login");
      router.refresh();
    }
  }

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-20 flex h-16 items-center justify-between lg:justify-end gap-3 border-b border-border bg-surface-card px-6"
    >
      {onOpenMobileSidebar ? (
        <button
          type="button"
          aria-label="Open navigation menu"
          onClick={onOpenMobileSidebar}
          className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-control bg-surface-card text-on-surface-muted hover:bg-surface-muted hover:text-on-surface cursor-pointer"
        >
          <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <line x1="4" x2="20" y1="12" y2="12" />
            <line x1="4" x2="20" y1="6" y2="6" />
            <line x1="4" x2="20" y1="18" y2="18" />
          </svg>
        </button>
      ) : null}

      <div className="ml-auto flex items-center gap-3">
        <div className="relative">
          <button
            type="button"
            aria-label="Notifications"
            aria-expanded={notifOpen}
            onClick={() => {
              setProfileOpen(false);
              setNotifOpen((prev) => !prev);
            }}
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-control bg-surface-card text-on-surface-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface cursor-pointer"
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
            {notifications.length > 0 ? (
              <span className="absolute top-1.5 right-1.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none font-medium text-on-primary">
                {notifications.length}
              </span>
            ) : null}
          </button>
          {notifOpen ? (
            <div className="absolute right-0 z-30 mt-2 w-80 overflow-hidden rounded-card border border-border bg-surface-card shadow-sm">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <span className="text-[15px] font-medium text-on-surface">Notifications</span>
                <span className="text-xs text-primary">{notifications.length} live</span>
              </div>
              <ul className="divide-y divide-border">
                {notifications.length > 0 ? (
                  notifications.map((item) => (
                    <li key={item.id}>
                      <Link
                        href={item.href}
                        onClick={() => setNotifOpen(false)}
                        className="block px-4 py-3 hover:bg-surface"
                      >
                        <p className="text-[13px] font-medium text-on-surface">{item.title}</p>
                        <p className="mt-0.5 text-xs text-on-surface-muted">{item.detail}</p>
                      </Link>
                    </li>
                  ))
                ) : (
                  <li className="px-4 py-6 text-center text-xs text-on-surface-muted">
                    No recent activity alerts.
                  </li>
                )}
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
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-primary-container text-[13px] font-medium text-primary hover:border-primary/40 cursor-pointer"
          >
            {userInitials}
          </button>
          {profileOpen ? (
            <div className="absolute right-0 z-30 mt-2 w-48 rounded-card border border-border bg-surface-card py-1 shadow-sm">
              <Link
                href="/dashboard/hotel-settings"
                onClick={() => setProfileOpen(false)}
                className="flex items-center gap-2 px-4 py-2 text-sm text-on-surface hover:bg-surface-muted"
              >
                Hotel Settings
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-error hover:bg-error-container/40 cursor-pointer"
              >
                Logout
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
