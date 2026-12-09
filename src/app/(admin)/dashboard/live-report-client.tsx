"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  calculateDashboardMetrics,
  dashboardDateKey,
  type DashboardPeriod,
  type DashboardSnapshot,
} from "@/lib/dashboard/dashboard-metrics";

export type ReportKind =
  | "reservations"
  | "occupancy"
  | "revenue"
  | "ota"
  | "inspections";

const INR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
const NUMBER = new Intl.NumberFormat("en-IN");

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

const TITLES: Record<ReportKind, { title: string; subtitle: string }> = {
  reservations: {
    title: "Reservation Reports",
    subtitle: "Live reservation counts, booking sources, and status distribution.",
  },
  occupancy: {
    title: "Occupancy Reports",
    subtitle: "Live room occupancy rates, category inventory, and stay-date trends.",
  },
  revenue: {
    title: "Revenue Reports",
    subtitle: "Live advance collections and booking revenue breakdown by payment mode.",
  },
  ota: {
    title: "OTA Reports",
    subtitle: "Live channel connection health, category mapping, and sync status.",
  },
  inspections: {
    title: "Inspection Reports",
    subtitle: "Live room inspection statuses and flagged audit counts across hotels.",
  },
};

export function LiveReportClient({
  kind,
  snapshot,
}: {
  kind: ReportKind;
  snapshot: DashboardSnapshot;
}) {
  const [liveSnapshot, setLiveSnapshot] = useState<DashboardSnapshot>(snapshot);
  const [hotelId, setHotelId] = useState("all");
  const [period, setPeriod] = useState<DashboardPeriod>("30d");
  const [isRefreshing, setIsRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const response = await fetch("/api/dashboard", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) return;
      const body = (await response.json()) as { ok?: boolean; data?: DashboardSnapshot };
      if (body.ok && body.data) {
        setLiveSnapshot(body.data);
      }
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const metrics = useMemo(
    () =>
      calculateDashboardMetrics(
        liveSnapshot,
        period,
        hotelId,
        new Date(liveSnapshot.generatedAt),
      ),
    [liveSnapshot, period, hotelId],
  );

  const selectedChannels = useMemo(
    () =>
      liveSnapshot.channels.filter(
        (channel) => hotelId === "all" || channel.hotelId === hotelId,
      ),
    [liveSnapshot.channels, hotelId],
  );

  const hotelNameById = useMemo(
    () => new Map(liveSnapshot.hotels.map((hotel) => [hotel.id, hotel.name])),
    [liveSnapshot.hotels],
  );

  const meta = TITLES[kind];
  const todayLabel = dashboardDateKey(liveSnapshot.generatedAt);

  return (
    <main className="flex-1 min-w-0 bg-surface p-gutter-xl">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-gutter-xl">
        <header className="flex flex-col gap-gutter-lg lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="font-title text-page-title text-on-surface">{meta.title}</h1>
            <p className="mt-1 font-body text-body-md text-on-surface-muted">{meta.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-md">
            <select
              aria-label="Filter by hotel"
              value={hotelId}
              onChange={(event) => setHotelId(event.target.value)}
              className="h-10 rounded-control border border-border bg-surface-card px-gutter-md text-body-md text-on-surface"
            >
              <option value="all">All accessible hotels</option>
              {liveSnapshot.hotels.map((hotel) => (
                <option key={hotel.id} value={hotel.id}>
                  {hotel.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Select report range"
              value={period}
              onChange={(event) => setPeriod(event.target.value as DashboardPeriod)}
              className="h-10 rounded-control border border-border bg-surface-card px-gutter-md text-body-md text-on-surface"
            >
              <option value="today">Today ({formatDate(todayLabel)})</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="month">This Month</option>
            </select>
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={isRefreshing}
              className="h-10 rounded-control border border-border bg-surface-card px-gutter-md text-body-md text-on-surface hover:bg-surface-muted disabled:opacity-60"
            >
              {isRefreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </header>

        <div className="rounded-control border border-info/20 bg-info-container px-gutter-lg py-gutter-md font-supporting text-supporting-sm text-on-info-container">
          Live data · Updated {formatTime(liveSnapshot.generatedAt)} · {formatDate(metrics.startDate)} – {formatDate(metrics.endDate)}
        </div>

        {kind === "reservations" && (
          <>
            <div className="grid gap-gutter-lg sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard label="Bookings in Range" value={NUMBER.format(metrics.bookingsInPeriod)} />
              <MetricCard label="Total Recent Shown" value={NUMBER.format(metrics.recentReservations.length)} />
              <MetricCard label="Active Hotels" value={NUMBER.format(metrics.hotelCount)} />
              <MetricCard label="Booking Sources" value={NUMBER.format(metrics.bookingSources.length)} />
            </div>
            <ReportTable
              title="Reservations by Source"
              columns={["Source", "Bookings"]}
              rows={metrics.bookingSources.map((s) => [s.label, NUMBER.format(s.count)])}
              emptyText="No reservations found in the selected range."
            />
            <ReportTable
              title="Latest Reservations"
              columns={["Booking ID", "Guest", "Hotel", "Room", "Check-in", "Check-out", "Status"]}
              rows={metrics.recentReservations.map((r) => [
                r.bookingCode,
                r.guestName,
                r.hotelName,
                `${r.roomNumber} · ${r.categoryName}`,
                formatDate(r.checkInDate),
                formatDate(r.checkOutDate),
                r.statusLabel,
              ])}
              emptyText="No reservations found."
            />
          </>
        )}

        {kind === "occupancy" && (
          <>
            <div className="grid gap-gutter-lg sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard label="Total Active Rooms" value={NUMBER.format(metrics.totalRooms)} />
              <MetricCard label="Occupied Rooms" value={NUMBER.format(metrics.occupiedRooms)} />
              <MetricCard label="Available Rooms" value={NUMBER.format(metrics.availableRooms)} />
              <MetricCard label="Reserved / Cleaning" value={NUMBER.format(metrics.roomStatuses.reserved + metrics.roomStatuses.cleaning)} />
            </div>
            <ReportTable
              title="Daily Occupancy Trend"
              columns={["Date", "Occupied Rooms", "Total Rooms", "Occupancy Rate"]}
              rows={metrics.occupancyDays.map((d) => [
                formatDate(d.date),
                NUMBER.format(d.occupied),
                NUMBER.format(d.total),
                `${d.rate.toFixed(1)}%`,
              ])}
              emptyText="No occupancy data available."
            />
            <ReportTable
              title="Category Breakdown"
              columns={["Category", "Total", "Available", "Occupied", "Reserved"]}
              rows={metrics.categories.map((c) => [
                c.name,
                NUMBER.format(c.total),
                NUMBER.format(c.available),
                NUMBER.format(c.occupied),
                NUMBER.format(c.reserved),
              ])}
              emptyText="No active room categories."
            />
          </>
        )}

        {kind === "revenue" && (
          <>
            <div className="grid gap-gutter-lg sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard label="Total Recorded Advances" value={INR.format(metrics.recordedAdvances)} />
              <MetricCard label="UPI Collections" value={INR.format(metrics.paymentTotals.upi)} />
              <MetricCard label="Card / EDC Collections" value={INR.format(metrics.paymentTotals.card)} />
              <MetricCard label="Cash Collections" value={INR.format(metrics.paymentTotals.cash)} />
            </div>
            <ReportTable
              title="Payment Mode Summary"
              columns={["Payment Mode", "Amount"]}
              rows={[
                ["UPI", INR.format(metrics.paymentTotals.upi)],
                ["Card / EDC", INR.format(metrics.paymentTotals.card)],
                ["Cash", INR.format(metrics.paymentTotals.cash)],
                ["Total", INR.format(metrics.recordedAdvances)],
              ]}
              emptyText="No payment records in this range."
            />
          </>
        )}

        {kind === "ota" && (
          <>
            <div className="grid gap-gutter-lg sm:grid-cols-2 lg:grid-cols-3">
              <MetricCard label="Connected Channels" value={NUMBER.format(metrics.ota.activeCount)} />
              <MetricCard label="Channels Needing Attention" value={NUMBER.format(metrics.ota.alertsCount)} />
              <MetricCard
                label="Last Sync"
                value={metrics.ota.lastSyncedAt ? formatTime(metrics.ota.lastSyncedAt) : "No sync"}
              />
            </div>
            <ReportTable
              title="Channel Connections"
              columns={["Hotel", "Channel", "Status", "Sync Enabled", "Mapped Categories", "Last Synced"]}
              rows={selectedChannels.map((c) => [
                hotelNameById.get(c.hotelId) ?? c.hotelId,
                c.channelName,
                c.status,
                c.isSyncEnabled ? "Enabled" : "Disabled",
                `${c.mappedCategoriesCount} / ${c.totalCategoriesCount}`,
                c.lastSyncedAt ? formatTime(c.lastSyncedAt) : "Never",
              ])}
              emptyText="No OTA channel connections configured."
            />
          </>
        )}

        {kind === "inspections" && (
          <>
            <div className="grid gap-gutter-lg sm:grid-cols-2 lg:grid-cols-3">
              <MetricCard label="Pending Inspections" value={NUMBER.format(metrics.inspections.pending)} />
              <MetricCard label="Completed Inspections" value={NUMBER.format(metrics.inspections.completed)} />
              <MetricCard label="Issues Flagged" value={NUMBER.format(metrics.inspections.flagged)} />
            </div>
            <ReportTable
              title="Inspection Statuses by Hotel"
              columns={["Hotel", "Overall Status", "Count"]}
              rows={liveSnapshot.inspections
                .filter((i) => hotelId === "all" || i.hotelId === hotelId)
                .map((i) => [
                  hotelNameById.get(i.hotelId) ?? i.hotelId,
                  i.overallStatus,
                  NUMBER.format(i.count),
                ])}
              emptyText="No room inspections recorded yet."
            />
          </>
        )}
      </div>
    </main>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <article className="rounded-card border border-border bg-surface-card p-gutter-xl">
      <p className="font-supporting text-supporting-sm text-on-surface-muted">{label}</p>
      <p className="mt-2 font-kpi text-kpi-value text-on-surface tabular-nums">{value}</p>
    </article>
  );
}

function ReportTable({
  title,
  columns,
  rows,
  emptyText,
}: {
  title: string;
  columns: string[];
  rows: string[][];
  emptyText: string;
}) {
  return (
    <section className="overflow-hidden rounded-card border border-border bg-surface-card">
      <div className="border-b border-border px-gutter-xl py-gutter-lg">
        <h2 className="font-section text-section-heading text-on-surface">{title}</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead className="bg-surface text-xs text-on-surface-muted">
            <tr>
              {columns.map((col) => (
                <th key={col} className="whitespace-nowrap px-4 py-3 font-medium">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.length ? (
              rows.map((row, idx) => (
                <tr key={idx} className="text-sm">
                  {row.map((cell, cellIdx) => (
                    <td key={cellIdx} className="whitespace-nowrap px-4 py-3 text-on-surface">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={columns.length} className="px-4 py-8 text-center text-sm text-on-surface-muted">
                  {emptyText}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
