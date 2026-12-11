"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Select } from "@/components/ui/select";
import { setRouteState } from "@/lib/navigation/clean-route-state";
import { findCatalogChannel } from "@/lib/ota/types";
import { formatIstDateTime } from "@/lib/utils/indian-format";
import type {
  ChannelConnectionDTO,
  ChannelConnectionsOverview,
} from "@/server/services/ota-channel-service";

type HotelOption = {
  id: string;
  name: string;
  code: string;
};

function formatRelativeTime(iso: string | null): string {
  if (!iso) return "Never";
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} min${mins === 1 ? "" : "s"} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function formatCompactRelativeTime(iso: string | null): string {
  if (!iso) return "—";
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function badgeToneClasses(tone: "primary" | "info" | "warning" | "success") {
  switch (tone) {
    case "info":
      return "bg-info-container text-on-info-container";
    case "warning":
      return "bg-warning-container text-on-warning-container";
    case "success":
      return "bg-success-container text-on-success-container";
    default:
      return "bg-primary-container text-primary";
  }
}

export function ChannelConnectionsClient({
  hotels,
  initialHotelId,
  initialOverview,
}: {
  hotels: HotelOption[];
  initialHotelId: string;
  initialOverview: ChannelConnectionsOverview;
}) {
  const router = useRouter();
  const [selectedHotelId, setSelectedHotelId] = useState(initialHotelId);
  const [overview, setOverview] = useState<ChannelConnectionsOverview>(initialOverview);
  const [loadingHotel, setLoadingHotel] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );
  const [autoSyncEnabled, setAutoSyncEnabled] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    const saved = window.localStorage.getItem("vconvention_ota_autosync_5m");
    return saved === null ? true : saved === "true";
  });
  const autoSyncBusyRef = useRef(false);

  const hotelNameById = new Map(hotels.map((h) => [h.id, h.name]));

  const refreshOverview = useCallback(async (hotelId: string) => {
    if (!hotelId) return;
    setLoadingHotel(true);
    try {
      const query = hotelId === "all" ? "" : `?hotelId=${encodeURIComponent(hotelId)}`;
      const res = await fetch(`/api/ota/connections${query}`, {
        credentials: "same-origin",
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setOverview(json.data);
      } else {
        setFeedback({ type: "error", text: json?.error?.message ?? "Failed to load channels." });
      }
    } catch {
      setFeedback({ type: "error", text: "Network error loading channel connections." });
    } finally {
      setLoadingHotel(false);
    }
  }, []);

  const hasEnabledChannels = overview.connections.some(
    (c) => c.isSyncEnabled && c.status !== "disabled",
  );

  useEffect(() => {
    if (!autoSyncEnabled || !hasEnabledChannels) return;

    const timer = window.setInterval(async () => {
      if (document.visibilityState !== "visible" || autoSyncBusyRef.current) return;
      autoSyncBusyRef.current = true;
      try {
        const res = await fetch("/api/ota/auto-sync", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(selectedHotelId && selectedHotelId !== "all" ? { hotelId: selectedHotelId } : {}),
            daysAhead: 30,
            includeRates: true,
            pullBookings: true,
          }),
        });
        if (res.ok) {
          await refreshOverview(selectedHotelId);
        }
      } catch {
        // Silent background retry on next cycle
      } finally {
        autoSyncBusyRef.current = false;
      }
    }, 5 * 60 * 1000);

    return () => window.clearInterval(timer);
  }, [autoSyncEnabled, hasEnabledChannels, selectedHotelId, refreshOverview]);

  function handleToggleAutoSync() {
    const next = !autoSyncEnabled;
    setAutoSyncEnabled(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("vconvention_ota_autosync_5m", String(next));
    }
  }

  async function handleHotelChange(nextHotelId: string) {
    setSelectedHotelId(nextHotelId);
    setFeedback(null);
    await refreshOverview(nextHotelId);
  }

  function openCreateModal() {
    const targetHotelId =
      selectedHotelId !== "all"
        ? selectedHotelId
        : (overview.connections[0]?.hotelId ?? hotels[0]?.id ?? "");
    setRouteState("channel-connections", { hotelId: targetHotelId });
    router.push("/dashboard/channel-connections/create");
  }

  function openEditModal(conn: ChannelConnectionDTO) {
    setRouteState("channel-connections", { id: conn.id, hotelId: conn.hotelId });
    router.push("/dashboard/channel-connections/edit");
  }

  async function handleToggleDisable(conn: ChannelConnectionDTO) {
    setBusyId(conn.id);
    setFeedback(null);
    const nextEnabled = !conn.isSyncEnabled;
    try {
      const res = await fetch(`/api/ota/connections/${conn.id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isSyncEnabled: nextEnabled }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "Failed to update channel state.");
      }
      setFeedback({
        type: "success",
        text: `${conn.channelName} ${nextEnabled ? "enabled" : "disabled"}.`,
      });
      await refreshOverview(selectedHotelId);
    } catch (error) {
      setFeedback({
        type: "error",
        text: error instanceof Error ? error.message : "Failed to update channel.",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleAutoFixAndSync(conn: ChannelConnectionDTO) {
    setBusyId(conn.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/ota/connections/${conn.id}/push-catalog`, {
        method: "POST",
        credentials: "same-origin",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "Auto-fix failed.");
      }
      const d = json.data;
      setFeedback({
        type: "success",
        text: `${conn.channelName} fixed & synced! ${d.mappedCount} room type(s) mapped and live availability pushed.`,
      });
      await refreshOverview(selectedHotelId);
    } catch (error) {
      setFeedback({
        type: "error",
        text: error instanceof Error ? error.message : "Auto-fix failed.",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleSyncChannel(conn: ChannelConnectionDTO) {
    setBusyId(conn.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/ota/connections/${conn.id}/sync`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ daysAhead: 30, includeRates: true }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "Sync failed.");
      }
      const mode = json.data?.availabilityResult?.mode ?? "simulated";
      setFeedback({
        type: "success",
        text: `${conn.channelName} synced (${mode === "live" ? "Channex Live" : "Simulated"} — ${json.data?.availabilityResult?.pushedCount ?? 0} availability updates).`,
      });
      await refreshOverview(selectedHotelId);
    } catch (error) {
      setFeedback({
        type: "error",
        text: error instanceof Error ? error.message : "Channel sync failed.",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleSyncAll() {
    if (!selectedHotelId) return;
    setSyncingAll(true);
    setFeedback(null);
    try {
      const targetHotelIds =
        selectedHotelId === "all"
          ? [...new Set(overview.connections.map((c) => c.hotelId))]
          : [selectedHotelId];

      let totalSynced = 0;
      const failedHotels: string[] = [];
      for (const hid of targetHotelIds) {
        try {
          const res = await fetch("/api/ota/connections/sync-all", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ hotelId: hid, daysAhead: 30, includeRates: true }),
          });
          const json = await res.json();
          if (!res.ok || !json.ok) {
            failedHotels.push(
              `${hotelNameById.get(hid) ?? "Hotel"}: ${json?.error?.message ?? "Sync failed"}`,
            );
          } else {
            totalSynced += json.data?.syncedCount ?? 0;
          }
        } catch {
          failedHotels.push(`${hotelNameById.get(hid) ?? "Hotel"}: Network error`);
        }
      }
      if (failedHotels.length > 0 && totalSynced === 0) {
        setFeedback({ type: "error", text: `Global sync failed — ${failedHotels.join("; ")}` });
      } else if (failedHotels.length > 0) {
        setFeedback({
          type: "error",
          text: `Synced ${totalSynced} channel(s), with errors: ${failedHotels.join("; ")}`,
        });
      } else {
        setFeedback({
          type: "success",
          text: `Synced ${totalSynced} active channel(s) via Channex.`,
        });
      }
      await refreshOverview(selectedHotelId);
    } catch (error) {
      setFeedback({
        type: "error",
        text: error instanceof Error ? error.message : "Global sync failed.",
      });
    } finally {
      setSyncingAll(false);
    }
  }

  const { summary, connections } = overview;

  return (
    <main className="min-w-0 flex-1 p-gutter-xl flex flex-col gap-gutter-xl overflow-x-clip">
      {/* Page Header */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-gutter-lg">
        <div className="min-w-0 flex flex-col gap-gutter-xs">
          <h1 className="font-title text-page-title text-on-surface">Channel Connections</h1>
          <p className="font-body text-body-md text-on-surface-muted">
            Manage live OTA API integrations, property codes, two-way inventory sync, and rate
            parity.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end self-end xl:self-auto gap-gutter-sm shrink-0">
          <Select
            aria-label="Select Hotel"
            value={selectedHotelId}
            disabled={loadingHotel || hotels.length === 0}
            onChange={(e) => handleHotelChange(e.target.value)}
            className="w-40 max-w-[165px] truncate"
          >
            {hotels.length > 1 ? <option value="all">All Hotels</option> : null}
            {hotels.map((hotel) => (
              <option key={hotel.id} value={hotel.id}>
                {hotel.name}
              </option>
            ))}
          </Select>

          <button
            type="button"
            role="switch"
            aria-checked={autoSyncEnabled}
            onClick={handleToggleAutoSync}
            title="Automatically sync availability, rates, and bookings every 5 minutes"
            className="cursor-pointer inline-flex items-center gap-2 h-10 px-3 rounded-control border border-border bg-surface-card hover:bg-surface-muted transition-colors duration-state-change whitespace-nowrap shrink-0"
          >
            <span
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150 ${
                autoSyncEnabled ? "bg-primary" : "bg-border"
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform duration-150 ${
                  autoSyncEnabled ? "translate-x-4.5" : "translate-x-1"
                }`}
              />
            </span>
            <span className="font-label text-label-md text-on-surface">Auto-Sync (5m)</span>
          </button>

          <button
            type="button"
            disabled={syncingAll || connections.length === 0}
            onClick={handleSyncAll}
            className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-md whitespace-nowrap shrink-0 rounded-control bg-surface-card text-on-surface border border-border hover:bg-surface-muted transition-colors duration-state-change disabled:opacity-50"
          >
            <svg
              className={`w-4 h-4 text-on-surface-muted ${syncingAll ? "animate-spin" : ""}`}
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
            <span className="font-label text-label-md">
              {syncingAll ? "Syncing..." : "Sync All Channels"}
            </span>
          </button>
          <button
            type="button"
            disabled={!selectedHotelId}
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-md whitespace-nowrap shrink-0 rounded-control bg-primary text-on-primary hover:bg-primary-hover transition-colors duration-state-change disabled:opacity-50"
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
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            <span className="font-label text-label-md">Connect Channel</span>
          </button>
        </div>
      </div>

      {feedback ? (
        <div
          role="status"
          className={`px-gutter-lg py-gutter-md rounded-control border font-body text-body-md flex items-center justify-between ${
            feedback.type === "success"
              ? "bg-success-container border-success/30 text-on-success-container"
              : "bg-error-container border-error/30 text-on-error-container"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="ml-4 text-xs underline opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Summary KPI Strip (4 Cards) */}
      <section
        aria-label="Channel Connection Metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch"
      >
        <article className="min-w-0 h-full bg-surface-card border border-border rounded-card p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-primary/30 hover:shadow-xs transition-all flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-medium text-on-surface-muted truncate">
              Connected Channels
            </h2>
            <span className="inline-flex items-center justify-center w-9 h-9 shrink-0 rounded-lg bg-primary-container text-primary ring-1 ring-inset ring-black/5">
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
                <path d="M9 17H7A5 5 0 0 1 7 7h2" />
                <path d="M15 7h2a5 5 0 1 1 0 10h-2" />
                <line x1="8" x2="16" y1="12" y2="12" />
              </svg>
            </span>
          </header>
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline gap-1.5">
              <p className="font-kpi text-[26px] leading-none font-semibold tracking-tight text-on-surface tabular-nums">
                {summary.activeCount}
              </p>
              <span className="text-xs font-medium text-on-surface-muted tabular-nums">
                / {summary.totalCount} active
              </span>
            </div>
            <div className="pt-2 border-t border-border/60">
              <p className="flex items-center gap-1.5 text-xs font-medium text-on-success-container truncate">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-success" />
                <span className="truncate">Channex REST API live</span>
              </p>
            </div>
          </div>
        </article>

        <article className="min-w-0 h-full bg-surface-card border border-border rounded-card p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-primary/30 hover:shadow-xs transition-all flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-medium text-on-surface-muted truncate">
              Sync Success Rate
            </h2>
            <span
              className={`inline-flex items-center justify-center w-9 h-9 shrink-0 rounded-lg ring-1 ring-inset ring-black/5 ${
                summary.syncSuccessRate >= 95
                  ? "bg-success-container text-on-success-container"
                  : "bg-warning-container text-on-warning-container"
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
                <circle cx="12" cy="12" r="10" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </span>
          </header>
          <div className="flex flex-col gap-2">
            <div className="flex flex-col gap-1.5">
              <p className="font-kpi text-[26px] leading-none font-semibold tracking-tight text-on-surface tabular-nums">
                {summary.syncSuccessRate.toFixed(1)}%
              </p>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                <div
                  className={`h-full rounded-full transition-all ${
                    summary.syncSuccessRate >= 95 ? "bg-success" : "bg-warning"
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, summary.syncSuccessRate))}%` }}
                />
              </div>
            </div>
            <div className="pt-2 border-t border-border/60">
              <p className="text-xs text-on-surface-muted tabular-nums truncate">
                {summary.updatesToday.toLocaleString()} update{summary.updatesToday === 1 ? "" : "s"}{" "}
                pushed today
              </p>
            </div>
          </div>
        </article>

        <article className="min-w-0 h-full bg-surface-card border border-border rounded-card p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-primary/30 hover:shadow-xs transition-all flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-medium text-on-surface-muted truncate">
              Last Global Sync
            </h2>
            <span className="inline-flex items-center justify-center w-9 h-9 shrink-0 rounded-lg bg-info-container text-on-info-container ring-1 ring-inset ring-black/5">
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
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </span>
          </header>
          <div className="flex flex-col gap-2">
            <p
              title={formatIstDateTime(summary.lastGlobalSyncAt)}
              className="font-kpi text-[26px] leading-none font-semibold tracking-tight text-on-surface tabular-nums"
            >
              {formatCompactRelativeTime(summary.lastGlobalSyncAt)}
            </p>
            <div className="pt-2 border-t border-border/60">
              <p className="text-xs text-on-surface-muted tabular-nums truncate">
                {summary.lastGlobalSyncAt
                  ? formatIstDateTime(summary.lastGlobalSyncAt)
                  : "Auto-sync & webhook active"}
              </p>
            </div>
          </div>
        </article>

        <article className="min-w-0 h-full bg-surface-card border border-border rounded-card p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-primary/30 hover:shadow-xs transition-all flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-medium text-on-surface-muted truncate">
              API Alerts
            </h2>
            <span
              className={`inline-flex items-center justify-center w-9 h-9 shrink-0 rounded-lg ring-1 ring-inset ring-black/5 ${
                summary.alertsCount > 0
                  ? "bg-warning-container text-on-warning-container"
                  : "bg-success-container text-on-success-container"
              }`}
            >
              {summary.alertsCount > 0 ? (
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
                  <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                  <line x1="12" y1="9" x2="12" y2="13" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
              ) : (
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
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
              )}
            </span>
          </header>
          <div className="flex flex-col gap-2">
            <p className="font-kpi text-[26px] leading-none font-semibold tracking-tight text-on-surface tabular-nums">
              {summary.alertsCount}
            </p>
            <div className="pt-2 border-t border-border/60">
              <p
                className={`flex items-center gap-1.5 text-xs font-medium truncate ${
                  summary.alertsCount > 0 ? "text-on-warning-container" : "text-on-success-container"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    summary.alertsCount > 0 ? "bg-warning" : "bg-success"
                  }`}
                />
                <span className="truncate">
                  {summary.firstAlertMessage ?? "All channels healthy"}
                </span>
              </p>
            </div>
          </div>
        </article>
      </section>

      {/* Connected OTA Channels Grid */}
      {connections.length === 0 ? (
        <section className="bg-surface-card border border-border rounded-card p-10 text-center flex flex-col items-center gap-gutter-md">
          <p className="font-section text-section-heading text-on-surface">
            No OTA channels connected yet
          </p>
          <p className="font-body text-body-md text-on-surface-muted max-w-md">
            Connect Booking.com, MakeMyTrip, Goibibo, Agoda, Expedia, or Airbnb via Channex to
            enable two-way room inventory and rate synchronization.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover transition-colors duration-state-change"
          >
            <span className="font-label text-label-md">+ Connect First Channel</span>
          </button>
        </section>
      ) : (
        <section
          aria-label="OTA Channel Cards"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch"
        >
          {connections.map((conn) => {
            const catalog = findCatalogChannel(conn.channelCode);
            const badgeText = catalog?.shortBadge ?? conn.channelName.slice(0, 1).toUpperCase();
            const badgeTone = catalog?.badgeTone ?? "primary";
            const idLabel = catalog?.propertyIdLabel ?? "Hotel ID";
            const hasMappingWarning =
              conn.status === "sync_warning" ||
              (conn.isSyncEnabled &&
                conn.totalCategoriesCount > 0 &&
                conn.mappedCategoriesCount < conn.totalCategoriesCount);
            const isDisabled = !conn.isSyncEnabled || conn.status === "disabled";
            const isBusy = busyId === conn.id;
            const hotelLabel = hotelNameById.get(conn.hotelId);

            return (
              <article
                key={conn.id}
                className="min-w-0 h-full bg-surface-card border border-border rounded-card p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-primary/30 transition-colors flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col gap-4">
                  <header className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 flex items-start gap-3">
                      <span
                        className={`inline-flex shrink-0 items-center justify-center w-10 h-10 rounded-control font-semibold text-sm ${badgeToneClasses(badgeTone)}`}
                      >
                        {badgeText}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3
                          title={conn.channelName}
                          className="font-semibold text-[15px] leading-snug text-on-surface truncate"
                        >
                          {conn.channelName}
                        </h3>
                        <p
                          title={`${idLabel}: ${conn.externalPropertyId}`}
                          className="mt-0.5 font-mono text-xs text-on-surface-muted truncate"
                        >
                          {idLabel}: {conn.externalPropertyId}
                        </p>
                        {selectedHotelId === "all" && hotelLabel ? (
                          <span
                            title={hotelLabel}
                            className="mt-1.5 inline-flex max-w-full items-center rounded-md bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-on-surface-muted truncate"
                          >
                            {hotelLabel}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {isDisabled ? (
                      <span className="shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-muted text-on-surface-muted text-xs font-medium">
                        <span className="w-1.5 h-1.5 rounded-full bg-on-surface-muted" aria-hidden="true" />
                        <span>Disabled</span>
                      </span>
                    ) : hasMappingWarning ? (
                      <span className="shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container text-xs font-medium">
                        <span className="w-1.5 h-1.5 rounded-full bg-warning" aria-hidden="true" />
                        <span>Sync Warning</span>
                      </span>
                    ) : (
                      <span className="shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success-container text-on-success-container text-xs font-medium">
                        <span className="w-1.5 h-1.5 rounded-full bg-success" aria-hidden="true" />
                        <span>Connected</span>
                      </span>
                    )}
                  </header>

                  <dl className="rounded-control border border-border/70 bg-surface/70 px-3.5 py-2.5 flex flex-col gap-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-on-surface-muted">Rooms Mapped</dt>
                      <dd
                        className={`font-semibold tabular-nums ${
                          hasMappingWarning ? "text-on-warning-container" : "text-on-surface"
                        }`}
                      >
                        {conn.mappedCategoriesCount} / {conn.totalCategoriesCount} Room Types
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-on-surface-muted">Commission</dt>
                      <dd className="font-semibold text-on-surface tabular-nums">
                        {conn.commissionPercent.toFixed(1)}%
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-on-surface-muted">Last Sync</dt>
                      <dd
                        title={formatIstDateTime(conn.lastSyncedAt)}
                        className="font-medium text-on-surface tabular-nums"
                      >
                        {formatRelativeTime(conn.lastSyncedAt)}
                      </dd>
                    </div>
                  </dl>
                </div>

                <footer className="flex items-center gap-2 pt-3 border-t border-border">
                  {hasMappingWarning && !isDisabled ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditModal(conn)}
                        className="cursor-pointer h-9 px-3 rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted text-xs font-medium whitespace-nowrap transition-colors duration-state-change"
                      >
                        Configure
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAutoFixAndSync(conn)}
                        className="cursor-pointer flex-1 h-9 px-3 rounded-control bg-primary text-on-primary hover:bg-primary-hover text-xs font-medium whitespace-nowrap transition-colors duration-state-change disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isBusy ? "Fixing..." : "Auto-Fix & Sync"}
                      </button>
                      <Link
                        href="/dashboard/room-rate-mapping"
                        onClick={() =>
                          setRouteState("room-rate-mapping-list", {
                            channelConnectionId: conn.id,
                            hotelId: conn.hotelId,
                          })
                        }
                        className="inline-flex items-center justify-center h-9 px-3 rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted text-xs font-medium whitespace-nowrap transition-colors duration-state-change"
                      >
                        Mappings
                      </Link>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditModal(conn)}
                        className="cursor-pointer flex-1 inline-flex items-center justify-center h-9 px-3 rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted text-xs font-medium whitespace-nowrap transition-colors duration-state-change"
                      >
                        Configure
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleDisable(conn)}
                        className={`cursor-pointer h-9 px-3 rounded-control border border-border bg-surface-card text-xs font-medium whitespace-nowrap transition-colors duration-state-change disabled:cursor-not-allowed disabled:opacity-50 ${
                          isDisabled
                            ? "text-on-success-container hover:bg-success-container"
                            : "text-on-error-container hover:bg-error-container"
                        }`}
                      >
                        {isDisabled ? "Enable" : "Disable"}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || isDisabled}
                        onClick={() => handleSyncChannel(conn)}
                        className="cursor-pointer flex-1 h-9 px-3 rounded-control bg-primary text-on-primary hover:bg-primary-hover text-xs font-medium whitespace-nowrap transition-colors duration-state-change disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isBusy ? "Syncing..." : "Sync Now"}
                      </button>
                    </>
                  )}
                </footer>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}
