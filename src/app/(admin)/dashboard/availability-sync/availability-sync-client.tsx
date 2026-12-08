"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { BrandingTheme } from "@/lib/branding/theme";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { Select } from "@/components/ui/select";
import { addDaysIso } from "@/lib/rooms/rules";
import {
  formatInr,
  formatIstDate,
  formatIstDateTime,
  todayIsoDateIst,
} from "@/lib/utils/indian-format";

type HotelOption = {
  id: string;
  name: string;
  code: string;
};

type CategoryOption = {
  id: string;
  name: string;
  code: string;
  baseRate: string | number;
  totalRooms: number;
};

type AvailabilityRoom = {
  id: string;
  categoryId: string;
  state: "available" | "reserved" | "occupied" | "blocked" | "cleaning" | "maintenance";
  isActive?: boolean;
};

type OtaConnection = {
  id: string;
  hotelId: string;
  channelName: string;
  isSyncEnabled: boolean;
  status: string;
  lastSyncedAt: string | null;
};

type OtaMapping = {
  id: string;
  channelConnectionId: string;
  roomCategoryId: string;
  isActive: boolean;
};

type OtaSyncLog = {
  id: string;
  affectedCategoryId: string | null;
  status: "success" | "failed" | "conflict" | "pending";
  createdAt: string;
};

type StopSellStatus = "open" | "low" | "stopped";

function deriveStopSell(available: number): {
  key: StopSellStatus;
  label: string;
  className: string;
} {
  if (available <= 0) {
    return {
      key: "stopped",
      label: "Stopped (0 left)",
      className: "bg-error-container text-on-error-container",
    };
  }
  if (available <= 2) {
    return {
      key: "low",
      label: "Low Threshold",
      className: "bg-warning-container text-on-warning-container",
    };
  }
  return {
    key: "open",
    label: "Open",
    className: "bg-surface-muted text-on-surface-muted",
  };
}

export function AvailabilitySyncClient({
  branding,
  userInitials,
}: {
  branding: BrandingTheme;
  userInitials: string;
}) {
  const [hotels, setHotels] = useState<HotelOption[]>([]);
  const [selectedHotelId, setSelectedHotelId] = useState<string>("");
  const [horizonDays, setHorizonDays] = useState<number>(1);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [stopSellFilter, setStopSellFilter] = useState<string>("all");

  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [rooms, setRooms] = useState<AvailabilityRoom[]>([]);
  const [connections, setConnections] = useState<OtaConnection[]>([]);
  const [mappings, setMappings] = useState<OtaMapping[]>([]);
  const [logs, setLogs] = useState<OtaSyncLog[]>([]);

  const [loading, setLoading] = useState(true);
  const [pushingAll, setPushingAll] = useState(false);
  const [pushingCategoryId, setPushingCategoryId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const todayIst = useMemo(() => todayIsoDateIst(), []);
  const endDateIst = useMemo(() => addDaysIso(todayIst, horizonDays), [todayIst, horizonDays]);

  const loadHotelAvailability = useCallback(async (hotelId: string, start: string, end: string) => {
    if (!hotelId) return;
    setLoading(true);
    try {
      const [catRes, availRes, connRes, mapRes, logRes] = await Promise.all([
        fetch(`/api/room-categories?hotelId=${encodeURIComponent(hotelId)}&status=active`, {
          credentials: "same-origin",
        }),
        fetch(
          `/api/room-availability?hotelId=${encodeURIComponent(hotelId)}&startDate=${encodeURIComponent(start)}&endDate=${encodeURIComponent(end)}`,
          { credentials: "same-origin" },
        ),
        fetch(`/api/ota/connections?hotelId=${encodeURIComponent(hotelId)}`, {
          credentials: "same-origin",
        }),
        fetch(`/api/ota/mappings?hotelId=${encodeURIComponent(hotelId)}`, {
          credentials: "same-origin",
        }),
        fetch(`/api/ota-sync?hotelId=${encodeURIComponent(hotelId)}`, {
          credentials: "same-origin",
        }),
      ]);

      const [catJson, availJson, connJson, mapJson, logJson] = await Promise.all([
        catRes.json(),
        availRes.json(),
        connRes.json(),
        mapRes.json(),
        logRes.json(),
      ]);

      setCategories(catJson.ok ? (catJson.data.categories ?? []) : []);
      setRooms(availJson.ok ? (availJson.data.rooms ?? []) : []);
      setConnections(connJson.ok ? (connJson.data.connections ?? []) : []);
      setMappings(mapJson.ok ? (mapJson.data.mappings ?? []) : []);
      setLogs(logJson.ok ? (logJson.data.logs ?? []) : []);
    } catch {
      setBanner({ type: "error", text: "Failed to load availability synchronisation data." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      const res = await fetch("/api/hotels?status=active", { credentials: "same-origin" });
      const json = await res.json();
      if (!active) return;
      if (res.ok && json.ok && Array.isArray(json.data?.hotels) && json.data.hotels.length > 0) {
        const list = json.data.hotels as HotelOption[];
        setHotels(list);
        setSelectedHotelId(list[0].id);
      } else {
        setLoading(false);
      }
    }
    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedHotelId) return;
    let active = true;
    async function load() {
      try {
        const [catRes, availRes, connRes, mapRes, logRes] = await Promise.all([
          fetch(`/api/room-categories?hotelId=${encodeURIComponent(selectedHotelId)}&status=active`, {
            credentials: "same-origin",
          }),
          fetch(
            `/api/room-availability?hotelId=${encodeURIComponent(selectedHotelId)}&startDate=${encodeURIComponent(todayIst)}&endDate=${encodeURIComponent(endDateIst)}`,
            { credentials: "same-origin" },
          ),
          fetch(`/api/ota/connections?hotelId=${encodeURIComponent(selectedHotelId)}`, {
            credentials: "same-origin",
          }),
          fetch(`/api/ota/mappings?hotelId=${encodeURIComponent(selectedHotelId)}`, {
            credentials: "same-origin",
          }),
          fetch(`/api/ota-sync?hotelId=${encodeURIComponent(selectedHotelId)}`, {
            credentials: "same-origin",
          }),
        ]);
        const [catJson, availJson, connJson, mapJson, logJson] = await Promise.all([
          catRes.json(),
          availRes.json(),
          connRes.json(),
          mapRes.json(),
          logRes.json(),
        ]);
        if (!active) return;
        setCategories(catJson.ok ? (catJson.data.categories ?? []) : []);
        setRooms(availJson.ok ? (availJson.data.rooms ?? []) : []);
        setConnections(connJson.ok ? (connJson.data.connections ?? []) : []);
        setMappings(mapJson.ok ? (mapJson.data.mappings ?? []) : []);
        setLogs(logJson.ok ? (logJson.data.logs ?? []) : []);
      } catch {
        if (active) {
          setBanner({ type: "error", text: "Failed to load availability synchronisation data." });
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [selectedHotelId, todayIst, endDateIst]);

  const activeConnectionIds = useMemo(
    () =>
      new Set(
        connections
          .filter((c) => c.isSyncEnabled && c.status !== "disabled")
          .map((c) => c.id),
      ),
    [connections],
  );

  const latestGlobalSync = useMemo(() => {
    const times = [
      ...connections.map((c) => c.lastSyncedAt).filter((v): v is string => Boolean(v)),
      ...logs.filter((l) => l.status === "success").map((l) => l.createdAt),
    ].sort((a, b) => new Date(b).getTime() - new Date(a).getTime());
    return times[0] ?? null;
  }, [connections, logs]);

  const matrixRows = useMemo(() => {
    return categories.map((cat) => {
      const catRooms = rooms.filter((r) => r.categoryId === cat.id);
      const physicalPool = catRooms.length || cat.totalRooms;
      const available = catRooms.filter((r) => r.state === "available").length;
      const blocked = catRooms.filter((r) => r.state === "blocked" || r.state === "maintenance").length;
      const occupiedOrReserved = catRooms.filter(
        (r) => r.state === "occupied" || r.state === "reserved",
      ).length;

      const mappedConnections = new Set(
        mappings
          .filter(
            (m) =>
              m.roomCategoryId === cat.id &&
              m.isActive &&
              activeConnectionIds.has(m.channelConnectionId),
          )
          .map((m) => m.channelConnectionId),
      ).size;

      const lastCatLog = logs.find(
        (l) => l.affectedCategoryId === cat.id || l.affectedCategoryId === null,
      );

      const stopSell = deriveStopSell(available);

      return {
        category: cat,
        physicalPool,
        available,
        occupiedOrReserved,
        blocked,
        mappedConnections,
        stopSell,
        lastSyncAt: lastCatLog?.createdAt ?? latestGlobalSync,
        lastSyncStatus: lastCatLog?.status ?? (mappedConnections > 0 ? "success" : "pending"),
      };
    });
  }, [categories, rooms, mappings, activeConnectionIds, logs, latestGlobalSync]);

  const filteredRows = useMemo(() => {
    return matrixRows.filter((row) => {
      if (categoryFilter !== "all" && row.category.id !== categoryFilter) return false;
      if (stopSellFilter !== "all" && row.stopSell.key !== stopSellFilter) return false;
      return true;
    });
  }, [matrixRows, categoryFilter, stopSellFilter]);

  const totalPhysical = matrixRows.reduce((sum, r) => sum + r.physicalPool, 0);
  const totalAvailable = matrixRows.reduce((sum, r) => sum + r.available, 0);
  const lowOrStoppedCount = matrixRows.filter(
    (r) => r.stopSell.key === "low" || r.stopSell.key === "stopped",
  ).length;

  async function handlePushAllAvailability() {
    if (!selectedHotelId) return;
    setPushingAll(true);
    setBanner(null);
    try {
      const res = await fetch("/api/ota/auto-sync", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId: selectedHotelId,
          daysAhead: Math.max(horizonDays, 14),
          includeRates: false,
          pullBookings: false,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setBanner({ type: "error", text: json.error?.message ?? "Availability push failed." });
        return;
      }
      setBanner({
        type: "success",
        text: `Pushed live availability (${Math.max(horizonDays, 14)}d horizon) to ${json.data.syncedCount} active channel(s).`,
      });
      await loadHotelAvailability(selectedHotelId, todayIst, endDateIst);
    } finally {
      setPushingAll(false);
    }
  }

  async function handlePushCategory(categoryId: string, categoryName: string) {
    if (!selectedHotelId) return;
    setPushingCategoryId(categoryId);
    setBanner(null);
    try {
      const res = await fetch("/api/ota-sync", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId: selectedHotelId,
          categoryId,
          channelName: "Channex",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setBanner({ type: "error", text: json.error?.message ?? "Category push failed." });
        return;
      }
      setBanner({
        type: "success",
        text: `Pushed authoritative availability for ${categoryName} to Channex.`,
      });
      await loadHotelAvailability(selectedHotelId, todayIst, endDateIst);
    } finally {
      setPushingCategoryId(null);
    }
  }

  return (
    <DashboardShell
      branding={branding}
      activeHref="/dashboard/availability-sync"
      userInitials={userInitials}
    >
      <div className="mx-auto w-full max-w-7xl space-y-6 p-6">
        {/* Header */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-on-surface">
              Availability Synchronisation
            </h1>
            <p className="mt-1 text-sm text-on-surface-muted">
              Monitor central room availability, stop-sell thresholds, and push live inventory to
              Channex ({formatIstDate(todayIst)} IST).
            </p>
          </div>

          <div className="flex flex-wrap lg:flex-nowrap shrink-0 items-center gap-3">
            <Select
              aria-label="Select Hotel"
              value={selectedHotelId}
              disabled={hotels.length === 0}
              onChange={(e) => {
                setCategoryFilter("all");
                setSelectedHotelId(e.target.value);
              }}
              className="w-44 max-w-[180px] truncate text-sm"
            >
              {hotels.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({h.code})
                </option>
              ))}
            </Select>

            <button
              type="button"
              disabled={pushingAll || activeConnectionIds.size === 0}
              onClick={() => void handlePushAllAvailability()}
              className="inline-flex h-10 shrink-0 whitespace-nowrap items-center gap-2 rounded-control bg-primary px-4 text-sm font-medium text-on-primary hover:opacity-90 disabled:opacity-50"
            >
              {pushingAll ? "Pushing..." : "Push All Availability"}
            </button>
          </div>
        </div>

        {banner ? (
          <div
            className={`flex items-center justify-between rounded-card border px-4 py-3 text-sm ${
              banner.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-rose-200 bg-rose-50 text-rose-900"
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="ml-4 text-xs font-medium underline"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {/* KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="min-w-0 rounded-card border border-border bg-surface-card p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <p className="text-xs font-medium uppercase tracking-wide text-on-surface-muted">
              Physical Inventory Pool
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-on-surface">
              {totalPhysical}
            </p>
            <p className="mt-1 text-xs text-on-surface-muted">
              Across {categories.length} room categor{categories.length === 1 ? "y" : "ies"}
            </p>
          </div>

          <div className="min-w-0 rounded-card border border-border bg-surface-card p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <p className="text-xs font-medium uppercase tracking-wide text-on-surface-muted">
              Available ({horizonDays === 1 ? "Today IST" : `Next ${horizonDays}d`})
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-on-surface">
              {totalAvailable}
            </p>
            <p className="mt-1 text-xs text-on-success-container">
              Central inventory authoritative
            </p>
          </div>

          <div className="min-w-0 rounded-card border border-border bg-surface-card p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <p className="text-xs font-medium uppercase tracking-wide text-on-surface-muted">
              Active OTA Channels
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-on-surface">
              {activeConnectionIds.size}
            </p>
            <p className="mt-1 truncate text-xs text-on-surface-muted">
              {latestGlobalSync ? `Last sync: ${formatIstDateTime(latestGlobalSync)}` : "Not synced yet"}
            </p>
          </div>

          <div className="min-w-0 rounded-card border border-border bg-surface-card p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <p className="text-xs font-medium uppercase tracking-wide text-on-surface-muted">
              Low / Stop-Sell Alerts
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-on-surface">
              {lowOrStoppedCount}
            </p>
            <p
              className={`mt-1 text-xs ${
                lowOrStoppedCount > 0 ? "text-on-warning-container" : "text-on-success-container"
              }`}
            >
              {lowOrStoppedCount > 0
                ? "Categories at ≤2 rooms or sold out"
                : "Healthy availability across categories"}
            </p>
          </div>
        </div>

        {/* Allocation Matrix Table */}
        <section
          aria-label="Inventory Allocation Matrix"
          className="overflow-hidden rounded-card border border-border bg-surface-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
            <div className="flex flex-wrap items-center gap-3">
              <Select
                aria-label="Filter by Date Horizon"
                value={String(horizonDays)}
                onChange={(e) => setHorizonDays(Number(e.target.value))}
                className="text-sm"
              >
                <option value="1">Today ({formatIstDate(todayIst)})</option>
                <option value="7">Next 7 Days</option>
                <option value="30">Next 30 Days</option>
              </Select>

              <Select
                aria-label="Filter by Room Category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="text-sm"
              >
                <option value="all">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </Select>

              <Select
                aria-label="Filter by Stop-Sell Status"
                value={stopSellFilter}
                onChange={(e) => setStopSellFilter(e.target.value)}
                className="text-sm"
              >
                <option value="all">All Stop-Sell Statuses</option>
                <option value="open">Open</option>
                <option value="low">Low Threshold</option>
                <option value="stopped">Stopped</option>
              </Select>
            </div>

            <Link
              href="/dashboard/sync-monitor"
              className="text-xs font-medium text-primary hover:underline"
            >
              View Full Sync Monitor →
            </Link>
          </div>

          {loading ? (
            <div className="p-10 text-center text-sm text-on-surface-muted">
              Loading room availability matrix...
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="p-10 text-center text-sm text-on-surface-muted">
              No room categories match the selected filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-surface text-xs uppercase text-on-surface-muted">
                  <tr>
                    <th className="whitespace-nowrap px-4 py-3">Room Category</th>
                    <th className="whitespace-nowrap px-4 py-3">Physical Pool</th>
                    <th className="whitespace-nowrap px-4 py-3">Available</th>
                    <th className="whitespace-nowrap px-4 py-3">Occupied / Blocked</th>
                    <th className="whitespace-nowrap px-4 py-3">Mapped Channels</th>
                    <th className="whitespace-nowrap px-4 py-3">Stop-Sell</th>
                    <th className="whitespace-nowrap px-4 py-3">Last Synced (IST)</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredRows.map((row) => {
                    const isPushing = pushingCategoryId === row.category.id;
                    return (
                      <tr key={row.category.id} className="hover:bg-surface/60">
                        <td className="whitespace-nowrap px-4 py-3">
                          <p className="font-medium text-on-surface">{row.category.name}</p>
                          <p className="text-xs text-on-surface-muted">
                            {row.category.code} • Base {formatInr(row.category.baseRate)}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 tabular-nums text-on-surface-muted">
                          {row.physicalPool}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums text-on-surface">
                          {row.available}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 tabular-nums text-on-surface-muted">
                          {row.occupiedOrReserved} occ / {row.blocked} blk
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-on-surface">
                          {row.mappedConnections > 0 ? (
                            <span className="inline-flex rounded-full bg-primary-container px-2.5 py-0.5 text-xs font-medium text-primary">
                              {row.mappedConnections} active
                            </span>
                          ) : (
                            <Link
                              href="/dashboard/room-rate-mapping"
                              className="text-xs font-medium text-amber-700 hover:underline"
                            >
                              Not mapped
                            </Link>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${row.stopSell.className}`}
                          >
                            {row.stopSell.label}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-on-surface-muted">
                          {row.lastSyncAt ? formatIstDateTime(row.lastSyncAt) : "Never"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <button
                            type="button"
                            disabled={isPushing}
                            onClick={() =>
                              void handlePushCategory(row.category.id, row.category.name)
                            }
                            className="h-8 rounded-control border border-border bg-surface-card px-3 text-xs font-medium text-on-surface hover:bg-surface-muted disabled:opacity-50"
                          >
                            {isPushing ? "Pushing..." : "Push Now"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </DashboardShell>
  );
}
