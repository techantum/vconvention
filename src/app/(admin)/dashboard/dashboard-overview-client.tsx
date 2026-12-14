"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Carousel, CarouselItem } from "@/components/ui/carousel";
import { Select } from "@/components/ui/select";
import {
  calculateDashboardMetrics,
  dashboardDateKey,
  type DashboardPeriod,
  type DashboardSnapshot,
} from "@/lib/dashboard/dashboard-metrics";
import {
  canViewNavResource,
  type SidebarAccessProfile,
} from "@/lib/navigation/rbac-navigation";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";

type DashboardTab = "overview" | "payments-ota" | "inspections";

const DASHBOARD_TABS: Array<{ id: DashboardTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "payments-ota", label: "Payments & OTA" },
  { id: "inspections", label: "Inspections" },
];

const INR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
const NUMBER = new Intl.NumberFormat("en-IN");
const SOURCE_COLORS = ["#4F46E5", "#3B82F6", "#10B981", "#F59E0B", "#EC4899", "#64748B"];

function formatDate(value: string) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(`${value.slice(0, 10)}T12:00:00+05:30`));
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}

function StatusBadge({ children, tone }: { children: string; tone: string }) {
  const tones: Record<string, string> = {
    success: "bg-success-container text-on-success-container",
    info: "bg-info-container text-on-info-container",
    warning: "bg-warning-container text-on-warning-container",
    error: "bg-error-container text-on-error-container",
    muted: "bg-surface-muted text-on-surface-muted",
  };
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${tones[tone] ?? tones.muted}`}
    >
      {children}
    </span>
  );
}

export function DashboardOverviewClient({
  snapshot,
  access = null,
}: {
  snapshot: DashboardSnapshot;
  access?: SidebarAccessProfile | null;
}) {
  const canViewHotels = canViewNavResource("hotels", access);
  const canViewInventory = canViewNavResource("room_inventory", access);
  const canViewAvailability = canViewNavResource("room_availability", access);
  const canViewRooms = canViewInventory || canViewAvailability;
  const canViewReservations =
    canViewNavResource("all_reservations", access) ||
    canViewNavResource("reservations_check_in", access);
  const canViewPayments =
    canViewNavResource("payment_transactions", access) ||
    canViewNavResource("payments_gst_invoices", access);
  const canViewOta =
    canViewNavResource("channel_connections", access) ||
    canViewNavResource("ota_sync", access);
  const canViewInspections =
    canViewNavResource("room_inspections", access) ||
    canViewNavResource("room_operations_audits", access);

  const visibleTabs = useMemo(
    () =>
      DASHBOARD_TABS.filter((tab) => {
        if (tab.id === "payments-ota") return canViewPayments || canViewOta;
        if (tab.id === "inspections") return canViewInspections;
        return true;
      }),
    [canViewPayments, canViewOta, canViewInspections],
  );

  const [fetchedSnapshot, setFetchedSnapshot] = useState<DashboardSnapshot | null>(null);
  const liveSnapshot = fetchedSnapshot ?? snapshot;
  const [activeTab, setActiveTab] = useState<DashboardTab>("overview");
  const [hotelId, setHotelId] = useState(
    () => pickDefaultVConventionHotelId(snapshot.hotels) || "all",
  );
  const [period, setPeriod] = useState<DashboardPeriod>("7d");
  const [search, setSearch] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const loadSnapshot = useCallback(async () => {
    const response = await fetch("/api/dashboard", {
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error("Unable to refresh live dashboard data.");
    }
    const body = (await response.json()) as { ok?: boolean; data?: DashboardSnapshot };
    if (body.ok && body.data) {
      setFetchedSnapshot(body.data);
      setRefreshError(null);
    }
  }, []);

  const handleManualRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await loadSnapshot();
    } catch (error) {
      setRefreshError(
        error instanceof Error ? error.message : "Unable to refresh live dashboard data.",
      );
    } finally {
      setIsRefreshing(false);
    }
  }, [loadSnapshot]);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (document.visibilityState === "visible") {
        void loadSnapshot().catch((error: unknown) => {
          if (active) {
            setRefreshError(
              error instanceof Error ? error.message : "Unable to refresh live dashboard data.",
            );
          }
        });
      }
    };
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [loadSnapshot]);

  const resolvedHotelId =
    hotelId === "all" || liveSnapshot.hotels.some((hotel) => hotel.id === hotelId)
      ? hotelId
      : pickDefaultVConventionHotelId(liveSnapshot.hotels) || "all";

  const metrics = useMemo(
    () =>
      calculateDashboardMetrics(
        liveSnapshot,
        period,
        resolvedHotelId,
        new Date(liveSnapshot.generatedAt),
      ),
    [liveSnapshot, period, resolvedHotelId],
  );
  const filteredReservations = useMemo(() => {
    const query = search.trim().toLowerCase();
    return metrics.recentReservations
      .filter((reservation) => {
        if (!query) return true;
        return `${reservation.bookingCode} ${reservation.guestName} ${reservation.hotelName} ${reservation.roomNumber}`
          .toLowerCase()
          .includes(query);
      })
      .slice(0, 5);
  }, [metrics.recentReservations, search]);
  const sourceTotal = metrics.bookingSources.reduce((sum, source) => sum + source.count, 0);
  const circumference = 289;
  const sourceSegments = metrics.bookingSources.map((source, index) => {
    const length = sourceTotal ? (source.count / sourceTotal) * circumference : 0;
    const offset = metrics.bookingSources
      .slice(0, index)
      .reduce(
        (sum, previous) => sum + (sourceTotal ? (previous.count / sourceTotal) * circumference : 0),
        0,
      );
    return {
      ...source,
      color: SOURCE_COLORS[index % SOURCE_COLORS.length],
      length,
      offset,
      percent: sourceTotal ? Math.round((source.count / sourceTotal) * 100) : 0,
    };
  });

  const chartPoints = metrics.occupancyDays.map((point, index) => ({
    ...point,
    x: 52 + (index * 580) / Math.max(1, metrics.occupancyDays.length - 1),
    y: 190 - (Math.min(100, point.rate) / 100) * 170,
  }));
  const chartLine = chartPoints.map((point) => `${point.x},${point.y}`).join(" ");
  const chartArea = chartPoints.length
    ? `${chartPoints[0]!.x},190 ${chartLine} ${chartPoints[chartPoints.length - 1]!.x},190`
    : "";
  const todayLabel = dashboardDateKey(liveSnapshot.generatedAt);

  return (
    <main className="flex-1 min-w-0 bg-surface p-gutter-xl">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-gutter-xl">
        <header className="flex flex-col gap-gutter-lg lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="font-title text-page-title text-on-surface">Dashboard</h1>
            <p className="mt-1 font-body text-body-md text-on-surface-muted">
              Welcome back! Here&apos;s an overview of your hotel operations.
            </p>
          </div>
          <Carousel
            aria-label="Dashboard filters"
            gap="md"
            className="w-full lg:w-auto lg:max-w-full"
            trackClassName="py-0.5"
          >
            <CarouselItem>
              <label className="sr-only" htmlFor="dashboard-hotel">
                Select hotel
              </label>
              <Select
                id="dashboard-hotel"
                aria-label="Select Hotel or Organisation"
                value={resolvedHotelId}
                onChange={(event) => setHotelId(event.target.value)}
                className="h-10 cursor-pointer pl-gutter-md pr-9"
                iconClassName="w-4 h-4 right-3"
              >
                <option value="all">All accessible hotels</option>
                {liveSnapshot.hotels.map((hotel) => (
                  <option key={hotel.id} value={hotel.id}>
                    {displayHotelName(hotel.name)}
                  </option>
                ))}
              </Select>
            </CarouselItem>
            <CarouselItem>
              <label className="sr-only" htmlFor="dashboard-period">
                Select date range
              </label>
              <Select
                id="dashboard-period"
                aria-label="Select Date Range"
                value={period}
                onChange={(event) => setPeriod(event.target.value as DashboardPeriod)}
                className="h-10 cursor-pointer pl-gutter-md pr-9"
                iconClassName="w-4 h-4 right-3"
              >
                <option value="today">Today ({formatDate(todayLabel)})</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
                <option value="month">This Month</option>
              </Select>
            </CarouselItem>
            <CarouselItem>
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => void handleManualRefresh()}
                disabled={isRefreshing}
                className="cursor-pointer disabled:cursor-wait"
              >
                {isRefreshing ? "Refreshing..." : "Refresh"}
              </Button>
            </CarouselItem>
          </Carousel>
        </header>

        {refreshError ? (
          <div
            role="status"
            aria-live="polite"
            className="rounded-control border border-error/30 bg-error-container px-gutter-lg py-gutter-md font-supporting text-supporting-sm text-on-error-container"
          >
            {refreshError}
          </div>
        ) : null}

        <Carousel
          as="nav"
          trackRole="tablist"
          aria-label="Dashboard sections"
          gap="sm"
          className="border-b border-border pb-3"
          trackClassName="py-0.5"
        >
          {visibleTabs.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 snap-start whitespace-nowrap cursor-pointer rounded-control px-4 py-2 text-sm font-medium transition-colors ${
                  selected
                    ? "bg-primary text-on-primary"
                    : "border border-border bg-surface-card text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </Carousel>

        {activeTab === "overview" && (
          <section
            aria-label="Key Performance Indicators"
            className="grid gap-gutter-lg sm:grid-cols-2 xl:grid-cols-3"
          >
          {canViewHotels ? (
            <KpiCard
              title="Total Hotels"
              value={NUMBER.format(metrics.hotelCount)}
              detail="Accessible active properties"
              href="/dashboard/hotels-organisations"
            />
          ) : null}
          {canViewRooms ? (
            <KpiCard
              title="Total Rooms"
              value={NUMBER.format(metrics.totalRooms)}
              detail={`${NUMBER.format(metrics.roomStatuses.available)} available · ${NUMBER.format(metrics.roomStatuses.occupied)} occupied · ${NUMBER.format(metrics.roomStatuses.reserved)} reserved`}
              href="/dashboard/room-inventory"
            />
          ) : null}
          {canViewAvailability ? (
            <KpiCard
              title="Available Rooms"
              value={NUMBER.format(metrics.availableRooms)}
              detail={`${metrics.totalRooms ? Math.round((metrics.availableRooms / metrics.totalRooms) * 100) : 0}% of active inventory`}
              href="/dashboard/room-availability"
            />
          ) : null}
          {canViewRooms ? (
            <KpiCard
              title="Occupied Rooms"
              value={NUMBER.format(metrics.occupiedRooms)}
              detail={`${NUMBER.format(metrics.occupiedRooms)} occupied · ${NUMBER.format(metrics.roomStatuses.reserved)} reserved`}
              href="/dashboard/room-inventory"
            />
          ) : null}
          {canViewReservations ? (
            <KpiCard
              title="Bookings in Range"
              value={NUMBER.format(metrics.bookingsInPeriod)}
              detail={`${formatDate(metrics.startDate)} – ${formatDate(metrics.endDate)}`}
              href="/dashboard/all-reservations"
            />
          ) : null}
          {canViewPayments ? (
            <KpiCard
              title="Recorded Advances"
              value={INR.format(metrics.recordedAdvances)}
              detail="Advance amounts recorded on bookings"
              href="/dashboard/payment-transactions"
            />
          ) : null}
          </section>
        )}

        {activeTab === "overview" && (canViewRooms || canViewReservations) && (
          <section
            aria-label="Occupancy and Booking Analytics"
            className="grid gap-gutter-lg xl:grid-cols-3"
          >
            {canViewRooms && (
              <article className="rounded-card border border-border bg-surface-card p-gutter-xl xl:col-span-2">
            <div className="mb-gutter-lg flex flex-wrap items-start justify-between gap-gutter-md">
              <div>
                <h2 className="font-section text-section-heading text-on-surface">
                  Room Occupancy Overview
                </h2>
                <p className="font-supporting text-supporting-sm text-on-surface-muted">
                  Occupancy calculated from active reservation stay dates.
                </p>
              </div>
              <p className="font-label text-label-md text-on-surface">
                {metrics.occupancyDays.length
                  ? `${metrics.occupancyDays[metrics.occupancyDays.length - 1]!.rate.toFixed(1)}% today`
                  : "—"}
              </p>
            </div>
            <svg
              viewBox="0 0 680 220"
              className="h-auto w-full"
              role="img"
              aria-label="Room occupancy history"
            >
              {[20, 62.5, 105, 147.5, 190].map((y) => (
                <line key={y} x1="44" y1={y} x2="660" y2={y} stroke="#E2E8F0" />
              ))}
              <polygon points={chartArea} fill="#4F46E5" fillOpacity="0.08" />
              <polyline
                points={chartLine}
                fill="none"
                stroke="#4F46E5"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {chartPoints.map((point, index) => (
                <g key={`${point.date}-${index}`}>
                  <circle
                    cx={point.x}
                    cy={point.y}
                    r="4"
                    fill="white"
                    stroke="#4F46E5"
                    strokeWidth="2"
                  />
                  <text x={point.x} y="212" textAnchor="middle" fill="#627188" fontSize="10">
                    {formatDate(point.date).replace(/ \d{4}$/, "")}
                  </text>
                </g>
              ))}
            </svg>
              </article>
            )}

            {canViewReservations && (
              <article className="rounded-card border border-border bg-surface-card p-gutter-xl">
            <h2 className="font-section text-section-heading text-on-surface">Booking Sources</h2>
            <p className="font-supporting text-supporting-sm text-on-surface-muted">
              Bookings created in the selected range
            </p>
            <div className="my-gutter-lg flex justify-center">
              <div className="relative h-44 w-44">
                <svg
                  viewBox="0 0 120 120"
                  className="h-full w-full -rotate-90"
                  role="img"
                  aria-label="Booking sources"
                >
                  <circle cx="60" cy="60" r="46" fill="none" stroke="#F1F5F9" strokeWidth="14" />
                  {sourceSegments.map((segment) => (
                    <circle
                      key={segment.label}
                      cx="60"
                      cy="60"
                      r="46"
                      fill="none"
                      stroke={segment.color}
                      strokeWidth="14"
                      strokeDasharray={`${segment.length} ${circumference}`}
                      strokeDashoffset={-segment.offset}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-section text-section-heading text-on-surface">
                    {NUMBER.format(sourceTotal)}
                  </span>
                  <span className="font-supporting text-supporting-sm text-on-surface-muted">
                    Bookings
                  </span>
                </div>
              </div>
            </div>
            <ul className="flex flex-col gap-gutter-sm">
              {sourceSegments.length ? (
                sourceSegments.map((source) => (
                  <li
                    key={source.label}
                    className="flex justify-between gap-gutter-sm text-supporting-sm"
                  >
                    <span className="flex min-w-0 items-center gap-2 text-on-surface">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: source.color }}
                      />
                      <span className="truncate">{source.label}</span>
                    </span>
                    <span className="shrink-0 text-on-surface-muted">
                      {source.percent}% ({source.count})
                    </span>
                  </li>
                ))
              ) : (
                <li className="text-supporting-sm text-on-surface-muted">
                  No bookings in this range.
                </li>
              )}
            </ul>
              </article>
            )}
          </section>
        )}

        {activeTab === "overview" && canViewRooms && (
          <section
            aria-label="Room Availability Overview"
            className="rounded-card border border-border bg-surface-card p-gutter-xl"
          >
          <div className="mb-gutter-lg">
            <h2 className="font-section text-section-heading text-on-surface">
              Room Availability Overview
            </h2>
            <p className="font-supporting text-supporting-sm text-on-surface-muted">
              Live status and category inventory from Room Inventory
            </p>
          </div>
          <div className="grid gap-gutter-md grid-cols-[repeat(auto-fit,minmax(160px,1fr))]">
            {[
              { label: "Available", value: metrics.roomStatuses.available, color: "bg-success" },
              { label: "Occupied", value: metrics.roomStatuses.occupied, color: "bg-primary" },
              { label: "Reserved", value: metrics.roomStatuses.reserved, color: "bg-info" },
              { label: "Blocked", value: metrics.roomStatuses.blocked, color: "bg-on-surface-muted" },
              { label: "Cleaning", value: metrics.roomStatuses.cleaning, color: "bg-warning" },
              { label: "Maintenance", value: metrics.roomStatuses.maintenance, color: "bg-error" },
            ]
              .filter((item) => item.value > 0)
              .map((item) => (
                <RoomStatusCard
                  key={item.label}
                  label={item.label}
                  value={item.value}
                  color={item.color}
                />
              ))}
          </div>
          <div className="mt-gutter-lg grid gap-gutter-md sm:grid-cols-2 xl:grid-cols-4">
            {metrics.categories.length ? (
              metrics.categories.map((category) => (
                <div
                  key={category.name}
                  className="rounded-control border border-border p-gutter-lg"
                >
                  <div className="flex justify-between gap-gutter-sm">
                    <span className="font-label text-label-md text-on-surface">
                      {category.name}
                    </span>
                    <span className="text-supporting-sm text-on-surface-muted">
                      {category.total} total
                    </span>
                  </div>
                  <div className="my-3 flex h-1.5 overflow-hidden rounded-full bg-surface-muted">
                    <div
                      className="h-full bg-primary"
                      style={{
                        width: `${category.total ? (category.occupied / category.total) * 100 : 0}%`,
                      }}
                    />
                    <div
                      className="h-full bg-info"
                      style={{
                        width: `${category.total ? (category.reserved / category.total) * 100 : 0}%`,
                      }}
                    />
                    <div
                      className="h-full bg-warning"
                      style={{
                        width: `${category.total ? (category.cleaning / category.total) * 100 : 0}%`,
                      }}
                    />
                    <div
                      className="h-full bg-error"
                      style={{
                        width: `${category.total ? (category.maintenance / category.total) * 100 : 0}%`,
                      }}
                    />
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs">
                    <span className="text-success">Available {category.available}</span>
                    <span className="text-primary">Occupied {category.occupied}</span>
                    <span className="text-info">Reserved {category.reserved}</span>
                    {category.cleaning > 0 ? (
                      <span className="text-warning">Cleaning {category.cleaning}</span>
                    ) : null}
                    {category.maintenance > 0 ? (
                      <span className="text-error">Maintenance {category.maintenance}</span>
                    ) : null}
                    {category.blocked > 0 ? (
                      <span className="text-on-surface-muted">Blocked {category.blocked}</span>
                    ) : null}
                    {Object.entries(category.otherStatuses).map(([statusKey, count]) => (
                      <span key={statusKey} className="capitalize text-on-surface-muted">
                        {statusKey.replace(/_/g, " ")} {count}
                      </span>
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <p className="text-supporting-sm text-on-surface-muted">
                No active room inventory is available.
              </p>
            )}
          </div>
          </section>
        )}

        {activeTab === "overview" && canViewReservations && (
          <section
            aria-label="Recent Reservations"
            className="overflow-hidden rounded-card border border-border bg-surface-card"
          >
          <div className="flex flex-col gap-gutter-md border-b border-border p-gutter-xl lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 className="font-section text-section-heading text-on-surface">
                Recent Reservations
              </h2>
              <p className="font-supporting text-supporting-sm text-on-surface-muted">
                Latest records from Reservations and Walk-In Booking
              </p>
            </div>
            <div className="flex flex-wrap gap-gutter-sm">
              <input
                type="search"
                aria-label="Search reservations"
                placeholder="Search booking or guest..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="h-10 rounded-control border border-border bg-surface-card px-gutter-md text-body-md"
              />
              <Button
                href="/dashboard/all-reservations"
                variant="secondary"
                size="md"
              >
                View All
              </Button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead className="bg-surface text-xs text-on-surface-muted">
                <tr>
                  {[
                    "Booking ID",
                    "Guest",
                    "Hotel",
                    "Room / Category",
                    "Source",
                    "Check-in",
                    "Check-out",
                    "Payment",
                    "Status",
                  ].map((heading) => (
                    <th key={heading} className="whitespace-nowrap px-4 py-3 font-medium">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredReservations.length ? (
                  filteredReservations.map((reservation) => (
                    <tr key={reservation.id} className="text-sm">
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-primary">
                        <Link
                          href={`/dashboard/all-reservations?reservationId=${encodeURIComponent(reservation.id)}`}
                        >
                          {reservation.bookingCode}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">{reservation.guestName}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-on-surface-muted">
                        {reservation.hotelName}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {reservation.roomNumber} · {reservation.categoryName}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-on-surface-muted">
                        {reservation.sourceLabel}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-on-surface-muted">
                        {formatDate(reservation.checkInDate)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-on-surface-muted">
                        {formatDate(reservation.checkOutDate)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <StatusBadge
                          tone={reservation.paymentLabel.startsWith("Paid") ? "success" : "warning"}
                        >
                          {reservation.paymentLabel}
                        </StatusBadge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <StatusBadge
                          tone={
                            reservation.status === "checked_in"
                              ? "info"
                              : reservation.status === "cancelled"
                                ? "error"
                                : reservation.status === "checked_out"
                                  ? "muted"
                                  : reservation.isPendingPayment
                                    ? "warning"
                                    : "success"
                          }
                        >
                          {reservation.statusLabel}
                        </StatusBadge>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-4 py-10 text-center text-sm text-on-surface-muted"
                    >
                      No reservations match the selected hotel, search, and status filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          </section>
        )}

        {(activeTab === "overview" ||
          activeTab === "payments-ota" ||
          activeTab === "inspections") && (
          <section aria-label="Operational Insights" className="grid gap-gutter-lg lg:grid-cols-3">
            {(activeTab === "overview" || activeTab === "payments-ota") && canViewPayments && (
              <InsightCard title="Recorded Advances" href="/dashboard/payment-transactions">
                <InsightRow label="UPI" value={INR.format(metrics.paymentTotals.upi)} />
                <InsightRow label="Card" value={INR.format(metrics.paymentTotals.card)} />
                <InsightRow label="Cash" value={INR.format(metrics.paymentTotals.cash)} />
              </InsightCard>
            )}
            {(activeTab === "overview" || activeTab === "payments-ota") && canViewOta && (
              <InsightCard title="OTA Synchronisation" href="/dashboard/channel-connections">
                <InsightRow label="Connected channels" value={`${metrics.ota.activeCount} Active`} />
                <InsightRow
                  label="Last synchronisation"
                  value={
                    metrics.ota.lastSyncedAt
                      ? formatTime(metrics.ota.lastSyncedAt)
                      : "No sync recorded"
                  }
                />
                <InsightRow
                  label="Channels needing attention"
                  value={NUMBER.format(metrics.ota.alertsCount)}
                />
              </InsightCard>
            )}
            {(activeTab === "overview" || activeTab === "inspections") && canViewInspections && (
              <InsightCard title="Room Inspections" href="/dashboard/room-inspections">
                <InsightRow
                  label="Pending inspections"
                  value={NUMBER.format(metrics.inspections.pending)}
                />
                <InsightRow
                  label="Completed inspections"
                  value={NUMBER.format(metrics.inspections.completed)}
                />
                <InsightRow
                  label="Issues flagged"
                  value={NUMBER.format(metrics.inspections.flagged)}
                />
              </InsightCard>
            )}
          </section>
        )}
      </div>
    </main>
  );
}

function KpiCard({
  title,
  value,
  detail,
  href,
}: {
  title: string;
  value: string;
  detail: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="rounded-card border border-border bg-surface-card p-gutter-xl transition-colors hover:border-primary/40"
    >
      <h2 className="font-label text-label-md text-on-surface-muted">{title}</h2>
      <p className="mt-3 font-kpi text-kpi-value text-on-surface tabular-nums">{value}</p>
      <p className="mt-1 font-supporting text-supporting-sm text-on-surface-muted">{detail}</p>
    </Link>
  );
}

function RoomStatusCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-control border border-border bg-surface p-gutter-md">
      <span className="flex items-center gap-2 text-sm text-on-surface">
        <span className={`h-2.5 w-2.5 rounded-full ${color}`} />
        {label}
      </span>
      <span className="font-label text-label-md tabular-nums">{NUMBER.format(value)}</span>
    </div>
  );
}

function InsightCard({
  title,
  href,
  children,
}: {
  title: string;
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="rounded-card border border-border bg-surface-card p-gutter-xl transition-colors hover:border-primary/40"
    >
      <h2 className="mb-gutter-md font-section text-section-heading text-on-surface">{title}</h2>
      <div className="flex flex-col">{children}</div>
    </Link>
  );
}

function InsightRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-gutter-md border-b border-border py-gutter-sm text-sm last:border-0">
      <span className="text-on-surface-muted">{label}</span>
      <span className="text-right font-medium text-on-surface">{value}</span>
    </div>
  );
}
