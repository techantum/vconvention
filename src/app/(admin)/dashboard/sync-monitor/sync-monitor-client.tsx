"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { BrandingTheme } from "@/lib/branding/theme";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";
import { formatIstDateTime } from "@/lib/utils/indian-format";

type HotelOption = {
  id: string;
  name: string;
  code: string;
};

type OtaSyncLog = {
  id: string;
  hotelId: string;
  channelName: string;
  triggerEvent: string;
  status: "success" | "failed" | "conflict" | "pending";
  affectedCategoryId: string | null;
  affectedRoomId: string | null;
  centralAvailableCount: number;
  otaReportedCount: number | null;
  conflictDetails: string | null;
  conflictStatus: "open" | "resolved" | "ignored" | null;
  payload: Record<string, unknown>;
  createdAt: string;
  resolvedAt: string | null;
};

function statusBadge(status: OtaSyncLog["status"]): { label: string; className: string } {
  switch (status) {
    case "success":
      return { label: "Success", className: "bg-success-container text-on-success-container" };
    case "failed":
      return { label: "Failed", className: "bg-error-container text-on-error-container" };
    case "conflict":
      return { label: "Conflict", className: "bg-warning-container text-on-warning-container" };
    default:
      return { label: "Pending", className: "bg-surface-muted text-on-surface-muted" };
  }
}

export function SyncMonitorClient({
  branding,
  userInitials,
}: {
  branding: BrandingTheme;
  userInitials: string;
}) {
  const [hotels, setHotels] = useState<HotelOption[]>([]);
  const [selectedHotelId, setSelectedHotelId] = useState<string>("all");
  const [logs, setLogs] = useState<OtaSyncLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [triggeringGlobal, setTriggeringGlobal] = useState(false);
  const [busyLogId, setBusyLogId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [channelFilter, setChannelFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  // Pagination
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Payload modal
  const [inspecting, setInspecting] = useState<OtaSyncLog | null>(null);

  const loadLogs = useCallback(async (hotelId: string, showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    try {
      const qs =
        hotelId && hotelId !== "all" ? `?hotelId=${encodeURIComponent(hotelId)}` : "";
      const res = await fetch(`/api/ota-sync${qs}`, { credentials: "same-origin" });
      const json = await res.json();
      if (res.ok && json.ok) {
        setLogs(json.data.logs ?? []);
      } else {
        setBanner({ type: "error", text: json.error?.message ?? "Failed to load sync logs." });
      }
    } catch {
      setBanner({ type: "error", text: "Failed to load sync logs." });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      const [hotelRes, logRes] = await Promise.all([
        fetch("/api/hotels?status=active", { credentials: "same-origin" }),
        fetch("/api/ota-sync", { credentials: "same-origin" }),
      ]);
      const [hotelJson, logJson] = await Promise.all([hotelRes.json(), logRes.json()]);
      if (!active) return;

      if (hotelRes.ok && hotelJson.ok && Array.isArray(hotelJson.data?.hotels)) {
        const fetchedHotels = hotelJson.data.hotels as HotelOption[];
        setHotels(fetchedHotels);
        if (fetchedHotels.length > 0) {
          const defaultId = pickDefaultVConventionHotelId(fetchedHotels);
          if (defaultId) {
            setSelectedHotelId((prev) => (prev === "all" ? defaultId : prev));
          }
        }
      }
      if (logRes.ok && logJson.ok) {
        setLogs(logJson.data.logs ?? []);
      }
      setLoading(false);
    }
    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  const hotelNameById = useMemo(
    () => new Map(hotels.map((h) => [h.id, h.name])),
    [hotels],
  );

  const channels = useMemo(
    () => [...new Set(logs.map((l) => l.channelName))].sort(),
    [logs],
  );

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (channelFilter !== "all" && log.channelName !== channelFilter) return false;
      if (statusFilter !== "all" && log.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hit =
          log.channelName.toLowerCase().includes(q) ||
          log.triggerEvent.toLowerCase().includes(q) ||
          (log.conflictDetails?.toLowerCase().includes(q) ?? false);
        if (!hit) return false;
      }
      return true;
    });
  }, [logs, channelFilter, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedLogs = useMemo(
    () => filteredLogs.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredLogs, safePage, pageSize],
  );

  const totalCount = logs.length;
  const successCount = logs.filter((l) => l.status === "success").length;
  const failedCount = logs.filter((l) => l.status === "failed").length;
  const openConflictsCount = logs.filter((l) => l.conflictStatus === "open").length;
  const successRate = totalCount > 0 ? ((successCount / totalCount) * 100).toFixed(1) : "—";

  async function handleHotelChange(nextHotelId: string) {
    setSelectedHotelId(nextHotelId);
    setChannelFilter("all");
    setPage(1);
    await loadLogs(nextHotelId, true);
  }

  async function handleTriggerGlobalSync() {
    setTriggeringGlobal(true);
    setBanner(null);
    try {
      const res = await fetch("/api/ota/auto-sync", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(selectedHotelId !== "all" ? { hotelId: selectedHotelId } : {}),
          daysAhead: 30,
          includeRates: true,
          pullBookings: true,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setBanner({ type: "error", text: json.error?.message ?? "Global sync failed." });
        return;
      }
      setBanner({
        type: "success",
        text: `Global sync finished: ${json.data.syncedCount} channel(s) pushed, ${json.data.bookingsIngested} booking(s) ingested.`,
      });
      await loadLogs(selectedHotelId, true);
    } catch {
      setBanner({ type: "error", text: "Network error while triggering global sync." });
    } finally {
      setTriggeringGlobal(false);
    }
  }

  async function handleResolveAndResync(log: OtaSyncLog) {
    setBusyLogId(log.id);
    setBanner(null);
    try {
      const res = await fetch("/api/ota-sync", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId: log.hotelId,
          channelName: log.channelName,
          categoryId: log.affectedCategoryId,
          resolveConflictId: log.id,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setBanner({ type: "error", text: json.error?.message ?? "Resolve & resync failed." });
        return;
      }
      setBanner({
        type: "success",
        text: `Conflict resolved and authoritative central availability re-pushed to ${log.channelName}.`,
      });
      await loadLogs(selectedHotelId, true);
    } catch {
      setBanner({ type: "error", text: "Network error while resolving conflict." });
    } finally {
      setBusyLogId(null);
    }
  }

  async function handleIgnoreConflict(log: OtaSyncLog) {
    setBusyLogId(log.id);
    setBanner(null);
    try {
      const res = await fetch(`/api/ota-sync/${log.id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conflictStatus: "ignored" }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setBanner({ type: "error", text: json.error?.message ?? "Could not ignore conflict." });
        return;
      }
      setBanner({ type: "success", text: "Conflict marked as ignored." });
      await loadLogs(selectedHotelId, true);
    } catch {
      setBanner({ type: "error", text: "Network error while updating conflict status." });
    } finally {
      setBusyLogId(null);
    }
  }

  async function handleRetryPush(log: OtaSyncLog) {
    setBusyLogId(log.id);
    setBanner(null);
    try {
      const res = await fetch("/api/ota-sync", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId: log.hotelId,
          channelName: log.channelName,
          categoryId: log.affectedCategoryId,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setBanner({ type: "error", text: json.error?.message ?? "Retry push failed." });
        return;
      }
      setBanner({
        type: "success",
        text: `Re-pushed availability to ${log.channelName}.`,
      });
      await loadLogs(selectedHotelId, true);
    } catch {
      setBanner({ type: "error", text: "Network error while retrying availability push." });
    } finally {
      setBusyLogId(null);
    }
  }

  return (
    <DashboardShell
      branding={branding}
      activeHref="/dashboard/sync-monitor"
      userInitials={userInitials}
    >
      <div className="mx-auto w-full max-w-7xl space-y-6 p-6">
        {/* Header */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-on-surface">
              Synchronisation Monitor
            </h1>
            <p className="mt-1 text-sm text-on-surface-muted">
              Real-time log of Channex ARI pushes, webhook sync events, failures, and overbooking
              conflict resolution (IST).
            </p>
          </div>

          <div className="flex flex-wrap lg:flex-nowrap shrink-0 items-center gap-3">
            <Select
              aria-label="Filter by Hotel"
              value={selectedHotelId}
              onChange={(e) => void handleHotelChange(e.target.value)}
              className="w-44 max-w-[180px] truncate text-sm"
            >
              <option value="all">All Hotels</option>
              {hotels.map((h) => (
                <option key={h.id} value={h.id}>
                  {displayHotelName(h.name)}
                </option>
              ))}
            </Select>

            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={refreshing}
              onClick={() => void loadLogs(selectedHotelId, true)}
            >
              {refreshing ? "Refreshing..." : "Refresh Logs"}
            </Button>

            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={triggeringGlobal}
              onClick={() => void handleTriggerGlobalSync()}
            >
              {triggeringGlobal ? "Syncing..." : "Trigger Global Sync"}
            </Button>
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
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setBanner(null)}
              className="ml-4"
            >
              Dismiss
            </Button>
          </div>
        ) : null}

        {/* KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="min-w-0 rounded-card border border-border bg-surface-card p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <p className="text-xs font-medium uppercase tracking-wide text-on-surface-muted">
              Total Sync Events
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-on-surface">
              {totalCount}
            </p>
            <p className="mt-1 text-xs text-on-surface-muted">Channex ARI &amp; webhook logs</p>
          </div>

          <div className="min-w-0 rounded-card border border-border bg-surface-card p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <p className="text-xs font-medium uppercase tracking-wide text-on-surface-muted">
              Success Rate
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-on-surface">
              {successRate === "—" ? "—" : `${successRate}%`}
            </p>
            <p className="mt-1 text-xs text-on-success-container">
              {successCount} acknowledged push{successCount === 1 ? "" : "es"}
            </p>
          </div>

          <div className="min-w-0 rounded-card border border-border bg-surface-card p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <p className="text-xs font-medium uppercase tracking-wide text-on-surface-muted">
              Failed Pushes
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-on-surface">
              {failedCount}
            </p>
            <p
              className={`mt-1 text-xs ${
                failedCount > 0 ? "text-on-error-container" : "text-on-success-container"
              }`}
            >
              {failedCount > 0 ? "Retry available per event" : "Zero delivery failures"}
            </p>
          </div>

          <div className="min-w-0 rounded-card border border-border bg-surface-card p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <p className="text-xs font-medium uppercase tracking-wide text-on-surface-muted">
              Open Conflicts
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-on-surface">
              {openConflictsCount}
            </p>
            <p
              className={`mt-1 text-xs ${
                openConflictsCount > 0 ? "text-on-warning-container" : "text-on-success-container"
              }`}
            >
              {openConflictsCount > 0
                ? "Central inventory preserved; resolve below"
                : "No unresolved inventory conflicts"}
            </p>
          </div>
        </div>

        {/* Sync Event Logs Table */}
        <section
          aria-label="Sync Event Logs"
          className="rounded-card border border-border bg-surface-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search channel, operation, or details..."
              aria-label="Search sync logs"
              className="h-10 w-full max-w-xs rounded-control border border-border bg-surface px-3 text-sm text-on-surface placeholder:text-on-surface-muted"
            />

            <div className="flex flex-wrap items-center gap-3">
              <Select
                aria-label="Filter by Channel"
                value={channelFilter}
                onChange={(e) => {
                  setChannelFilter(e.target.value);
                  setPage(1);
                }}
                className="text-sm"
              >
                <option value="all">All Channels</option>
                {channels.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </Select>

              <Select
                aria-label="Filter by Sync Status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="text-sm"
              >
                <option value="all">All Statuses</option>
                <option value="success">Success</option>
                <option value="failed">Failed</option>
                <option value="conflict">Conflict</option>
                <option value="pending">Pending</option>
              </Select>
            </div>
          </div>

          {loading ? (
            <div className="p-10 text-center text-sm text-on-surface-muted">
              Loading synchronisation logs...
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="p-10 text-center text-sm text-on-surface-muted">
              No synchronisation events match your current filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-center text-sm">
                <thead className="border-b border-border bg-surface text-xs uppercase text-on-surface-muted">
                  <tr>
                    <th className="whitespace-nowrap px-4 py-3 text-center">Timestamp (IST)</th>
                    <th className="whitespace-nowrap px-4 py-3 text-center">Channel</th>
                    <th className="whitespace-nowrap px-4 py-3 text-center">Operation</th>
                    <th className="whitespace-nowrap px-4 py-3 text-center">Central / OTA</th>
                    <th className="whitespace-nowrap px-4 py-3 text-center">Status</th>
                    <th className="whitespace-nowrap px-4 py-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paginatedLogs.map((log) => {
                    const badge = statusBadge(log.status);
                    const isBusy = busyLogId === log.id;
                    return (
                      <tr key={log.id} className="hover:bg-surface/60">
                        <td className="whitespace-nowrap px-4 py-3 text-center text-xs tabular-nums text-on-surface-muted">
                          {formatIstDateTime(log.createdAt)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-center">
                          <p className="font-medium text-on-surface">{log.channelName}</p>
                          {selectedHotelId === "all" && hotelNameById.get(log.hotelId) ? (
                            <p className="text-xs text-on-surface-muted">
                              {hotelNameById.get(log.hotelId)}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <p className="font-mono text-xs text-on-surface">{log.triggerEvent}</p>
                          {log.conflictDetails ? (
                            <p className="mx-auto mt-0.5 max-w-md truncate text-xs text-on-surface-muted">
                              {log.conflictDetails}
                            </p>
                          ) : null}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-center tabular-nums text-on-surface-muted">
                          {log.centralAvailableCount} / {log.otaReportedCount ?? "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                            {log.conflictStatus ? (
                              <span className="inline-flex rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-medium capitalize text-on-surface-muted">
                                {log.conflictStatus}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-center">
                          <div className="inline-flex items-center gap-2">
                            {log.conflictStatus === "open" ? (
                              <>
                                <Button
                                  type="button"
                                  variant="primary"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() => void handleResolveAndResync(log)}
                                >
                                  {isBusy ? "Resyncing..." : "Resolve & Resync"}
                                </Button>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() => void handleIgnoreConflict(log)}
                                >
                                  Ignore
                                </Button>
                              </>
                            ) : log.status === "failed" ? (
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => void handleRetryPush(log)}
                              >
                                {isBusy ? "Retrying..." : "Retry"}
                              </Button>
                            ) : null}

                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => setInspecting(log)}
                            >
                              Payload
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {!loading && filteredLogs.length > 0 ? (
            <Pagination
              page={safePage}
              pageSize={pageSize}
              totalItems={filteredLogs.length}
              onPageChange={setPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              }}
              itemLabel="sync events"
            />
          ) : null}
        </section>
      </div>

      {/* Payload Modal */}
      {inspecting ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-2xl rounded-card border border-border bg-surface-card p-6 shadow-lg">
            <div>
              <h2 className="text-lg font-semibold text-on-surface">
                Sync Event Payload — {inspecting.channelName}
              </h2>
              <p className="font-mono text-xs text-on-surface-muted">
                {inspecting.triggerEvent} • {formatIstDateTime(inspecting.createdAt)}
              </p>
            </div>

            {inspecting.conflictDetails ? (
              <div className="mt-4 rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                {inspecting.conflictDetails}
              </div>
            ) : null}

            <pre className="mt-4 max-h-80 overflow-auto rounded-control border border-border bg-surface p-4 font-mono text-xs text-on-surface">
              {JSON.stringify(inspecting.payload ?? {}, null, 2)}
            </pre>

            <div className="mt-5 flex justify-end">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setInspecting(null)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </DashboardShell>
  );
}
