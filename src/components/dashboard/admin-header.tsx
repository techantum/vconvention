"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { DashboardSnapshot } from "@/lib/dashboard/dashboard-metrics";

export type AdminHeaderProps = {
  activeHref?: string;
  userInitials: string;
  onOpenMobileSidebar?: () => void;
};

type NotificationTone = "info" | "warning" | "error";

type HeaderNotification = {
  id: string;
  title: string;
  detail: string;
  href: string;
  tone: NotificationTone;
};

const READ_STORAGE_KEY = "vconvention:header-notif-read";
const DISMISSED_STORAGE_KEY = "vconvention:header-notif-dismissed";
const MAX_STORED_IDS = 200;
const POLL_INTERVAL_MS = 30_000;

function readStoredIdSet(key: string): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((v): v is string => typeof v === "string"))
      : new Set();
  } catch {
    return new Set();
  }
}

function writeStoredIdSet(key: string, ids: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    const trimmed = Array.from(ids).slice(-MAX_STORED_IDS);
    window.localStorage.setItem(key, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function toneDotClass(tone: NotificationTone): string {
  switch (tone) {
    case "error":
      return "bg-error";
    case "warning":
      return "bg-warning";
    default:
      return "bg-primary";
  }
}

function buildNotifications(data: DashboardSnapshot): HeaderNotification[] {
  const items: HeaderNotification[] = [];

  const flaggedCount = data.inspections
    .filter((i) => ["Issues Flagged", "Damaged", "Missing"].includes(i.overallStatus))
    .reduce((sum, i) => sum + i.count, 0);
  if (flaggedCount > 0) {
    items.push({
      id: `inspections-flagged-${flaggedCount}`,
      title: `${flaggedCount} Flagged Room Inspection${flaggedCount === 1 ? "" : "s"}`,
      detail: "Review room readiness & checklist issues",
      href: "/dashboard/room-inspections",
      tone: "warning",
    });
  }

  const errorChannels = data.channels.filter((c) =>
    ["error", "disconnected", "failed"].includes(c.status.toLowerCase()),
  );
  if (errorChannels.length > 0) {
    items.push({
      id: `channels-error-${errorChannels.length}`,
      title: `${errorChannels.length} OTA Channel Sync Issue${errorChannels.length === 1 ? "" : "s"}`,
      detail: errorChannels.map((c) => c.channelName).slice(0, 2).join(", "),
      href: "/dashboard/sync-monitor",
      tone: "error",
    });
  }

  const paymentHotelSet = new Set(data.paymentHotelIds);
  const pendingPaymentCount = data.reservations.filter(
    (r) => r.isPendingPayment && paymentHotelSet.has(r.hotelId),
  ).length;
  if (pendingPaymentCount > 0) {
    items.push({
      id: `payments-pending-${pendingPaymentCount}`,
      title: `${pendingPaymentCount} Pending Payment${pendingPaymentCount === 1 ? "" : "s"}`,
      detail: "Follow up on outstanding reservation balances",
      href: "/dashboard/outstanding-payments",
      tone: "warning",
    });
  }

  const pendingInspectionCount = data.inspections
    .filter((i) => i.overallStatus === "Pending")
    .reduce((sum, i) => sum + i.count, 0);
  if (pendingInspectionCount > 0) {
    items.push({
      id: `inspections-pending-${pendingInspectionCount}`,
      title: `${pendingInspectionCount} Pending Room Inspection${pendingInspectionCount === 1 ? "" : "s"}`,
      detail: "Awaiting room verification & approval",
      href: "/dashboard/room-inspections",
      tone: "info",
    });
  }

  for (const reservation of data.reservations.slice(0, 3)) {
    items.push({
      id: `res-${reservation.id}-${reservation.status}`,
      title: `${reservation.statusLabel}: ${reservation.bookingCode}`,
      detail: `${reservation.guestName} · Room ${reservation.roomNumber} (${reservation.sourceLabel})`,
      href: `/dashboard/all-reservations?reservationId=${encodeURIComponent(reservation.id)}`,
      tone: "info",
    });
  }

  return items;
}

export function AdminHeader({
  activeHref = "/dashboard",
  userInitials,
  onOpenMobileSidebar,
}: AdminHeaderProps) {
  const router = useRouter();
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState<HeaderNotification[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());
  const [refreshing, setRefreshing] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setReadIds(readStoredIdSet(READ_STORAGE_KEY));
    setDismissedIds(readStoredIdSet(DISMISSED_STORAGE_KEY));
  }, []);

  const loadNotifications = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    try {
      const res = await fetch("/api/dashboard", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!res.ok) return;
      const body = (await res.json()) as { ok?: boolean; data?: DashboardSnapshot };
      if (!body.ok || !body.data) return;
      setNotifications(buildNotifications(body.data));
    } catch {
      // Ignore transient notification fetch errors
    } finally {
      if (showSpinner) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [activeHref, loadNotifications]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadNotifications();
      }
    }, POLL_INTERVAL_MS);

    function handleFocusOrVisible() {
      if (document.visibilityState === "visible") {
        void loadNotifications();
      }
    }

    window.addEventListener("focus", handleFocusOrVisible);
    document.addEventListener("visibilitychange", handleFocusOrVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", handleFocusOrVisible);
      document.removeEventListener("visibilitychange", handleFocusOrVisible);
    };
  }, [loadNotifications]);

  const visibleNotifications = useMemo(
    () => notifications.filter((item) => !dismissedIds.has(item.id)),
    [notifications, dismissedIds],
  );

  const unreadCount = useMemo(
    () => visibleNotifications.filter((item) => !readIds.has(item.id)).length,
    [visibleNotifications, readIds],
  );

  function markAsRead(id: string) {
    setReadIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      writeStoredIdSet(READ_STORAGE_KEY, next);
      return next;
    });
  }

  function markAllAsRead() {
    setReadIds((prev) => {
      const next = new Set(prev);
      for (const item of visibleNotifications) {
        next.add(item.id);
      }
      writeStoredIdSet(READ_STORAGE_KEY, next);
      return next;
    });
  }

  function dismissNotification(id: string) {
    setDismissedIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      writeStoredIdSet(DISMISSED_STORAGE_KEY, next);
      return next;
    });
    markAsRead(id);
  }

  function clearAllNotifications() {
    setDismissedIds((prev) => {
      const next = new Set(prev);
      for (const item of visibleNotifications) {
        next.add(item.id);
      }
      writeStoredIdSet(DISMISSED_STORAGE_KEY, next);
      return next;
    });
    markAllAsRead();
  }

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
            {unreadCount > 0 ? (
              <span className="absolute top-1.5 right-1.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none font-medium text-on-primary">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            ) : null}
          </button>
          {notifOpen ? (
            <div className="absolute right-0 z-30 mt-2 w-80 sm:w-96 overflow-hidden rounded-card border border-border bg-surface-card shadow-lg">
              <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="text-[15px] font-medium text-on-surface">Notifications</span>
                  <span className="rounded-full bg-primary-container px-2 py-0.5 text-[11px] font-medium text-primary">
                    {unreadCount > 0 ? `${unreadCount} unread` : "All caught up"}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {unreadCount > 0 ? (
                    <button
                      type="button"
                      onClick={markAllAsRead}
                      className="cursor-pointer rounded-control px-2 py-1 text-xs font-medium text-primary hover:bg-primary-container/50"
                    >
                      Mark all read
                    </button>
                  ) : null}
                  <button
                    type="button"
                    aria-label="Refresh notifications"
                    onClick={() => void loadNotifications(true)}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-control text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
                  >
                    <svg
                      className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
                      <path d="M21 3v5h-5" />
                    </svg>
                  </button>
                </div>
              </div>
              <ul className="max-h-96 divide-y divide-border overflow-y-auto">
                {visibleNotifications.length > 0 ? (
                  visibleNotifications.map((item) => {
                    const isUnread = !readIds.has(item.id);
                    return (
                      <li
                        key={item.id}
                        className={`group flex items-start gap-2 px-4 py-3 transition-colors hover:bg-surface ${
                          isUnread ? "bg-primary-container/20" : ""
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                            isUnread ? toneDotClass(item.tone) : "bg-transparent"
                          }`}
                        />
                        <Link
                          href={item.href}
                          onClick={() => {
                            markAsRead(item.id);
                            setNotifOpen(false);
                          }}
                          className="min-w-0 flex-1"
                        >
                          <p
                            className={`truncate text-[13px] ${
                              isUnread
                                ? "font-semibold text-on-surface"
                                : "font-medium text-on-surface-muted"
                            }`}
                          >
                            {item.title}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-on-surface-muted">
                            {item.detail}
                          </p>
                        </Link>
                        <button
                          type="button"
                          aria-label={`Dismiss ${item.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            dismissNotification(item.id);
                          }}
                          className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-control text-on-surface-muted opacity-70 transition-opacity hover:bg-surface-muted hover:text-on-surface group-hover:opacity-100"
                        >
                          <svg
                            className="h-3.5 w-3.5"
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
                      </li>
                    );
                  })
                ) : (
                  <li className="px-4 py-6 text-center text-xs text-on-surface-muted">
                    No active notifications.
                  </li>
                )}
              </ul>
              {visibleNotifications.length > 0 ? (
                <div className="flex items-center justify-end border-t border-border bg-surface/50 px-4 py-2">
                  <button
                    type="button"
                    onClick={clearAllNotifications}
                    className="cursor-pointer text-xs font-medium text-on-surface-muted hover:text-on-surface"
                  >
                    Clear all
                  </button>
                </div>
              ) : null}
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
