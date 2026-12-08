"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Select } from "@/components/ui/select";
import { findCatalogChannel, OTA_CHANNEL_CATALOG } from "@/lib/ota/types";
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
  const [selectedHotelId, setSelectedHotelId] = useState(initialHotelId);
  const [overview, setOverview] = useState<ChannelConnectionsOverview>(initialOverview);
  const [loadingHotel, setLoadingHotel] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  // Auto-Sync State (persisted in localStorage)
  const [autoSyncEnabled, setAutoSyncEnabled] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    const saved = window.localStorage.getItem("vconvention_ota_autosync_enabled");
    return saved === null ? true : saved === "true";
  });
  const [autoSyncIntervalSec, setAutoSyncIntervalSec] = useState<number>(() => {
    if (typeof window === "undefined") return 300;
    const saved = Number(window.localStorage.getItem("vconvention_ota_autosync_interval"));
    return saved === 120 || saved === 300 || saved === 900 ? saved : 300;
  });
  const [secondsUntilNextSync, setSecondsUntilNextSync] = useState<number>(300);
  const [autoSyncRunning, setAutoSyncRunning] = useState(false);
  const [lastAutoSyncSummary, setLastAutoSyncSummary] = useState<string | null>(null);
  const autoSyncBusyRef = useRef(false);

  // Connect / Configure Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingConnection, setEditingConnection] = useState<ChannelConnectionDTO | null>(null);
  const [formHotelId, setFormHotelId] = useState(
    initialHotelId !== "all" ? initialHotelId : (initialOverview.connections[0]?.hotelId ?? hotels[0]?.id ?? ""),
  );
  const [formChannelCode, setFormChannelCode] = useState("BDC");
  const [formChannelName, setFormChannelName] = useState("Booking.com");
  const [formExternalPropertyId, setFormExternalPropertyId] = useState("");
  const [formChannexPropertyId, setFormChannexPropertyId] = useState("");
  const [formApiKey, setFormApiKey] = useState("");
  const [formCommission, setFormCommission] = useState("15");
  const [formIsSyncEnabled, setFormIsSyncEnabled] = useState(true);
  const [savingForm, setSavingForm] = useState(false);

  // Channex Property Helper state
  const [channexProps, setChannexProps] = useState<
    Array<{ id: string; title: string; currency: string; country: string }>
  >([]);
  const [loadingChannexProps, setLoadingChannexProps] = useState(false);
  const [creatingChannexProp, setCreatingChannexProp] = useState(false);
  const [modalNotice, setModalNotice] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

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

  const runAutoSyncNow = useCallback(
    async (silent = false) => {
      if (autoSyncBusyRef.current) return;
      const enabledCount = overview.connections.filter(
        (c) => c.isSyncEnabled && c.status !== "disabled",
      ).length;
      if (enabledCount === 0) return;

      autoSyncBusyRef.current = true;
      setAutoSyncRunning(true);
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
        const json = await res.json();
        if (res.ok && json.ok) {
          const d = json.data as {
            syncedCount: number;
            failedCount: number;
            bookingsIngested: number;
          };
          const summaryText = `Synced ${d.syncedCount} channel${d.syncedCount === 1 ? "" : "s"}${
            d.bookingsIngested > 0 ? ` • ${d.bookingsIngested} new OTA booking(s)` : ""
          }${d.failedCount > 0 ? ` • ${d.failedCount} warning(s)` : ""}`;
          setLastAutoSyncSummary(summaryText);
          if (!silent) {
            setFeedback({ type: d.failedCount > 0 ? "error" : "success", text: `Auto-sync: ${summaryText}.` });
          }
          await refreshOverview(selectedHotelId);
        } else if (!silent) {
          setFeedback({
            type: "error",
            text: json?.error?.message ?? "Auto-sync cycle failed.",
          });
        }
      } catch {
        if (!silent) {
          setFeedback({ type: "error", text: "Network error during auto-sync." });
        }
      } finally {
        autoSyncBusyRef.current = false;
        setAutoSyncRunning(false);
        setSecondsUntilNextSync(autoSyncIntervalSec);
      }
    },
    [overview.connections, selectedHotelId, autoSyncIntervalSec, refreshOverview],
  );

  useEffect(() => {
    if (!autoSyncEnabled) return;
    const enabledChannelsCount = overview.connections.filter(
      (c) => c.isSyncEnabled && c.status !== "disabled",
    ).length;
    if (enabledChannelsCount === 0) return;

    const tick = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      setSecondsUntilNextSync((prev) => {
        if (prev <= 1) {
          void runAutoSyncNow(true);
          return autoSyncIntervalSec;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(tick);
  }, [autoSyncEnabled, autoSyncIntervalSec, overview.connections, runAutoSyncNow]);

  function handleToggleAutoSync() {
    const next = !autoSyncEnabled;
    setAutoSyncEnabled(next);
    setSecondsUntilNextSync(autoSyncIntervalSec);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("vconvention_ota_autosync_enabled", String(next));
    }
  }

  function handleAutoSyncIntervalChange(nextSec: number) {
    setAutoSyncIntervalSec(nextSec);
    setSecondsUntilNextSync(nextSec);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("vconvention_ota_autosync_interval", String(nextSec));
    }
  }

  async function handleHotelChange(nextHotelId: string) {
    setSelectedHotelId(nextHotelId);
    setFeedback(null);
    await refreshOverview(nextHotelId);
  }

  function openCreateModal() {
    const first = OTA_CHANNEL_CATALOG[0];
    setEditingConnection(null);
    setFormHotelId(
      selectedHotelId !== "all"
        ? selectedHotelId
        : (overview.connections[0]?.hotelId ?? hotels[0]?.id ?? ""),
    );
    setFormChannelCode(first.code);
    setFormChannelName(first.name);
    setFormExternalPropertyId("");
    setFormChannexPropertyId("");
    setFormApiKey("");
    setFormCommission(String(first.defaultCommission));
    setFormIsSyncEnabled(true);
    setModalNotice(null);
    setShowAdvanced(false);
    setModalOpen(true);
  }

  function openEditModal(conn: ChannelConnectionDTO) {
    setEditingConnection(conn);
    setFormHotelId(conn.hotelId);
    setFormChannelCode(conn.channelCode);
    setFormChannelName(conn.channelName);
    setFormExternalPropertyId(conn.externalPropertyId);
    setFormChannexPropertyId(conn.channexPropertyId ?? "");
    setFormApiKey("");
    setFormCommission(String(conn.commissionPercent));
    setFormIsSyncEnabled(conn.isSyncEnabled);
    setModalNotice(null);
    setShowAdvanced(true);
    setModalOpen(true);
  }

  async function handlePullChannexProperties() {
    setLoadingChannexProps(true);
    setModalNotice(null);
    try {
      const res = await fetch("/api/ota/channex/properties", { credentials: "same-origin" });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "Failed to pull Channex properties.");
      }
      const list = json.data?.properties ?? [];
      setChannexProps(list);
      setModalNotice(
        list.length > 0
          ? `Found ${list.length} Channex propert${list.length === 1 ? "y" : "ies"}. Select one below to auto-fill.`
          : "No properties found in Channex yet. Click \"Auto-Create in Channex\" to create one.",
      );
    } catch (error) {
      setModalNotice(error instanceof Error ? error.message : "Failed to load Channex properties.");
    } finally {
      setLoadingChannexProps(false);
    }
  }

  async function handleAutoCreateChannexProperty() {
    const targetHotelId = editingConnection ? editingConnection.hotelId : formHotelId;
    if (!targetHotelId) return;
    setCreatingChannexProp(true);
    setModalNotice(null);
    try {
      const res = await fetch("/api/ota/channex/properties", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hotelId: targetHotelId }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "Failed to create Channex property.");
      }
      const propId: string = json.data.propertyId;
      setFormChannexPropertyId(propId);
      if (!formExternalPropertyId.trim() || formChannelCode === "CHX") {
        setFormExternalPropertyId(propId);
      }
      setModalNotice(
        `${json.data.message} Property ID filled: ${propId}`,
      );
    } catch (error) {
      setModalNotice(
        error instanceof Error ? error.message : "Failed to auto-create Channex property.",
      );
    } finally {
      setCreatingChannexProp(false);
    }
  }

  function handleChannelSelectChange(code: string) {
    setFormChannelCode(code);
    const catalog = findCatalogChannel(code);
    if (catalog) {
      setFormChannelName(catalog.name);
      setFormCommission(String(catalog.defaultCommission));
    }
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    const targetHotelId = editingConnection ? editingConnection.hotelId : formHotelId;
    if (!targetHotelId) return;
    setSavingForm(true);
    setFeedback(null);

    try {
      if (editingConnection) {
        const res = await fetch(`/api/ota/connections/${editingConnection.id}`, {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            channelName: formChannelName,
            externalPropertyId: formExternalPropertyId,
            channexPropertyId: formChannexPropertyId || null,
            ...(formApiKey.trim() ? { apiKey: formApiKey.trim() } : {}),
            commissionPercent: Number(formCommission),
            isSyncEnabled: formIsSyncEnabled,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "Failed to update channel connection.");
        }
        setFeedback({ type: "success", text: `${formChannelName} configuration updated.` });
      } else if (!showAdvanced && !formExternalPropertyId.trim()) {
        // Simple 1-click flow: auto-create property, save connection, push rooms/rates, map & sync!
        const res = await fetch("/api/ota/quick-connect", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hotelId: targetHotelId,
            channelCode: formChannelCode,
            channelName: formChannelName,
            commissionPercent: Number(formCommission),
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "Automatic setup failed.");
        }
        const d = json.data;
        setFeedback({
          type: "success",
          text: `${formChannelName} connected & synced! ${d.mappedCount} room type(s) mapped and ${d.availabilityPushed} availability updates pushed.`,
        });
      } else {
        const res = await fetch("/api/ota/connections", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hotelId: targetHotelId,
            provider: "channex",
            channelCode: formChannelCode,
            channelName: formChannelName,
            externalPropertyId: formExternalPropertyId,
            channexPropertyId: formChannexPropertyId || null,
            apiKey: formApiKey.trim() || null,
            commissionPercent: Number(formCommission),
            isSyncEnabled: formIsSyncEnabled,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "Failed to connect channel.");
        }
        const modeLabel =
          json.data?.connectionTest?.mode === "live" ? "Channex Live API" : "Channex Simulation";
        setFeedback({
          type: "success",
          text: `${formChannelName} connected via ${modeLabel}.`,
        });
      }

      setModalOpen(false);
      await refreshOverview(selectedHotelId);
    } catch (error) {
      setFeedback({
        type: "error",
        text: error instanceof Error ? error.message : "Could not save channel connection.",
      });
    } finally {
      setSavingForm(false);
    }
  }

  async function handleDeleteConnection(conn: ChannelConnectionDTO) {
    setSavingForm(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/ota/connections/${conn.id}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "Failed to delete channel connection.");
      }
      setModalOpen(false);
      setFeedback({ type: "success", text: `${conn.channelName} connection removed.` });
      await refreshOverview(selectedHotelId);
    } catch (error) {
      setFeedback({
        type: "error",
        text: error instanceof Error ? error.message : "Could not delete channel connection.",
      });
    } finally {
      setSavingForm(false);
    }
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
      for (const hid of targetHotelIds) {
        const res = await fetch("/api/ota/connections/sync-all", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ hotelId: hid, daysAhead: 30, includeRates: true }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "Global sync failed.");
        }
        totalSynced += json.data?.syncedCount ?? 0;
      }
      setFeedback({
        type: "success",
        text: `Synced ${totalSynced} active channel(s) via Channex.`,
      });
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
    <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-lg">
        <div className="min-w-0 flex flex-col gap-gutter-xs">
          <h1 className="font-title text-page-title text-on-surface">Channel Connections</h1>
          <p className="font-body text-body-md text-on-surface-muted">
            Manage live OTA API integrations, property codes, two-way inventory sync, and rate
            parity.
          </p>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap shrink-0 items-center gap-gutter-sm">
          <Select
            aria-label="Select Hotel"
            value={selectedHotelId}
            disabled={loadingHotel || hotels.length === 0}
            onChange={(e) => handleHotelChange(e.target.value)}
            className="w-44 max-w-[180px] truncate"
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
        <article className="min-w-0 h-full bg-surface-card border border-border rounded-card p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-primary/30 transition-colors flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-label text-xs font-medium uppercase tracking-wide text-on-surface-muted truncate">
              Connected Channels
            </h2>
            <span className="inline-flex items-center justify-center w-8 h-8 shrink-0 rounded-control bg-primary-container text-primary">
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
          <div className="flex flex-col gap-1">
            <div className="flex items-baseline gap-2">
              <p className="font-kpi text-2xl font-semibold tracking-tight text-on-surface tabular-nums">
                {summary.activeCount}
              </p>
              <span className="text-sm font-medium text-on-surface-muted">
                / {summary.totalCount} active
              </span>
            </div>
            <p className="flex items-center gap-1.5 font-supporting text-xs text-on-success-container truncate">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-success" />
              <span className="truncate">Channex REST API connected</span>
            </p>
          </div>
        </article>

        <article className="min-w-0 h-full bg-surface-card border border-border rounded-card p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-primary/30 transition-colors flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-label text-xs font-medium uppercase tracking-wide text-on-surface-muted truncate">
              Sync Success Rate
            </h2>
            <span
              className={`inline-flex items-center justify-center w-8 h-8 shrink-0 rounded-control ${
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
          <div className="flex flex-col gap-1">
            <p className="font-kpi text-2xl font-semibold tracking-tight text-on-surface tabular-nums">
              {summary.syncSuccessRate.toFixed(1)}%
            </p>
            <p className="font-supporting text-xs text-on-surface-muted truncate">
              {summary.updatesToday.toLocaleString()} update{summary.updatesToday === 1 ? "" : "s"}{" "}
              pushed today
            </p>
          </div>
        </article>

        <article className="min-w-0 h-full bg-surface-card border border-border rounded-card p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-primary/30 transition-colors flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-label text-xs font-medium uppercase tracking-wide text-on-surface-muted truncate">
              Last Global Sync
            </h2>
            <span className="inline-flex items-center justify-center w-8 h-8 shrink-0 rounded-control bg-info-container text-on-info-container">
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
          <div className="flex flex-col gap-1">
            <p
              title={formatIstDateTime(summary.lastGlobalSyncAt)}
              className="font-kpi text-2xl font-semibold tracking-tight text-on-surface tabular-nums"
            >
              {formatCompactRelativeTime(summary.lastGlobalSyncAt)}
            </p>
            <p className="font-supporting text-xs text-on-surface-muted truncate">
              {summary.lastGlobalSyncAt
                ? formatIstDateTime(summary.lastGlobalSyncAt)
                : autoSyncEnabled
                  ? "Auto-sync & webhook active"
                  : "Real-time webhook active"}
            </p>
          </div>
        </article>

        <article className="min-w-0 h-full bg-surface-card border border-border rounded-card p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-primary/30 transition-colors flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-label text-xs font-medium uppercase tracking-wide text-on-surface-muted truncate">
              API Alerts
            </h2>
            <span
              className={`inline-flex items-center justify-center w-8 h-8 shrink-0 rounded-control ${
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
          <div className="flex flex-col gap-1">
            <p className="font-kpi text-2xl font-semibold tracking-tight text-on-surface tabular-nums">
              {summary.alertsCount}
            </p>
            <p
              className={`flex items-center gap-1.5 font-supporting text-xs truncate ${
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
        </article>
      </section>

      {/* Auto-Sync Control Bar */}
      <section
        aria-label="Automatic Channel Synchronisation"
        className="bg-surface-card border border-border rounded-card px-gutter-xl py-gutter-lg flex flex-col md:flex-row md:items-center md:justify-between gap-gutter-md"
      >
        <div className="flex items-start sm:items-center gap-gutter-md">
          <span
            className={`mt-1 sm:mt-0 inline-block h-2.5 w-2.5 shrink-0 rounded-full ${
              autoSyncRunning
                ? "bg-primary animate-pulse"
                : autoSyncEnabled && summary.activeCount > 0
                  ? "bg-success"
                  : "bg-on-surface-muted/40"
            }`}
          />
          <div>
            <p className="font-label text-label-md text-on-surface">
              Two-Way Auto-Sync{" "}
              <span
                className={`ml-1.5 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                  autoSyncEnabled
                    ? "bg-success-container text-on-success-container"
                    : "bg-surface-muted text-on-surface-muted"
                }`}
              >
                {autoSyncRunning ? "Syncing..." : autoSyncEnabled ? "Active" : "Paused"}
              </span>
            </p>
            <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
              {autoSyncRunning
                ? "Pushing availability & rates and pulling new Channex bookings..."
                : autoSyncEnabled && summary.activeCount > 0
                  ? `Auto-syncs on room/rate changes & every ${Math.round(autoSyncIntervalSec / 60)}m (next in ${Math.floor(secondsUntilNextSync / 60)}m ${String(secondsUntilNextSync % 60).padStart(2, "0")}s)${lastAutoSyncSummary ? ` • Last: ${lastAutoSyncSummary}` : ""}`
                  : summary.activeCount === 0
                    ? "Enable at least one channel connection to run automatic two-way sync."
                    : "Periodic auto-sync is paused. Room & rate changes still push automatically for enabled channels."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
          <Select
            aria-label="Auto-Sync Interval"
            value={autoSyncIntervalSec}
            onChange={(e) => handleAutoSyncIntervalChange(Number(e.target.value))}
            className="h-9 bg-surface text-supporting-sm"
          >
            <option value={120}>Every 2 min</option>
            <option value={300}>Every 5 min</option>
            <option value={900}>Every 15 min</option>
          </Select>

          <button
            type="button"
            onClick={handleToggleAutoSync}
            className={`h-9 px-gutter-md rounded-control border font-label text-supporting-sm transition-colors ${
              autoSyncEnabled
                ? "border-border bg-surface-card text-on-surface hover:bg-surface-muted"
                : "border-primary bg-primary text-on-primary hover:bg-primary-hover"
            }`}
          >
            {autoSyncEnabled ? "Pause Auto-Sync" : "Enable Auto-Sync"}
          </button>

          <button
            type="button"
            disabled={autoSyncRunning || summary.activeCount === 0}
            onClick={() => void runAutoSyncNow(false)}
            className="h-9 px-gutter-md rounded-control bg-primary-container text-primary hover:bg-primary hover:text-on-primary font-label text-supporting-sm transition-colors disabled:opacity-50"
          >
            {autoSyncRunning ? "Syncing..." : "Run Now"}
          </button>
        </div>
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
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-stretch"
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

            return (
              <article
                key={conn.id}
                className="h-full bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col justify-between gap-gutter-lg"
              >
                <div className="flex flex-col gap-gutter-md">
                  <header className="flex items-start justify-between gap-gutter-sm">
                    <div className="flex items-center gap-gutter-md">
                      <span
                        className={`inline-flex items-center justify-center w-10 h-10 rounded-control font-section text-card-title ${badgeToneClasses(badgeTone)}`}
                      >
                        {badgeText}
                      </span>
                      <div>
                        <h3 className="font-body text-card-title text-on-surface">
                          {conn.channelName}
                        </h3>
                        <p className="font-supporting text-supporting-sm text-on-surface-muted tabular-nums">
                          {idLabel}: {conn.externalPropertyId}
                        </p>
                        {selectedHotelId === "all" && hotelNameById.get(conn.hotelId) ? (
                          <p className="font-supporting text-supporting-sm text-primary">
                            {hotelNameById.get(conn.hotelId)}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    {isDisabled ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-muted text-on-surface-muted font-supporting text-supporting-sm">
                        <span className="w-1.5 h-1.5 rounded-full bg-on-surface-muted" aria-hidden="true" />
                        <span>Disabled</span>
                      </span>
                    ) : hasMappingWarning ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-supporting text-supporting-sm">
                        <span className="w-1.5 h-1.5 rounded-full bg-warning" aria-hidden="true" />
                        <span>Sync Warning</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm">
                        <span className="w-1.5 h-1.5 rounded-full bg-success" aria-hidden="true" />
                        <span>Connected</span>
                      </span>
                    )}
                  </header>

                  <div className="border-t border-border pt-gutter-md flex flex-col gap-gutter-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-supporting text-supporting-sm text-on-surface-muted">
                        Rooms Mapped
                      </span>
                      <span
                        className={`font-label text-label-md tabular-nums ${
                          hasMappingWarning ? "text-on-warning-container" : "text-on-surface"
                        }`}
                      >
                        {conn.mappedCategoriesCount} / {conn.totalCategoriesCount} Room Types
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-supporting text-supporting-sm text-on-surface-muted">
                        Commission
                      </span>
                      <span className="font-label text-label-md text-on-surface tabular-nums">
                        {conn.commissionPercent.toFixed(1)}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-supporting text-supporting-sm text-on-surface-muted">
                        Last Sync
                      </span>
                      <span className="font-supporting text-supporting-sm text-on-surface tabular-nums">
                        {formatRelativeTime(conn.lastSyncedAt)}
                      </span>
                    </div>
                  </div>
                </div>

                <footer className="flex items-center gap-gutter-sm pt-gutter-sm border-t border-border">
                  {hasMappingWarning && !isDisabled ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditModal(conn)}
                        className="h-9 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md transition-colors duration-state-change"
                      >
                        Configure
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAutoFixAndSync(conn)}
                        className="flex-1 h-9 px-gutter-md rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md transition-colors duration-state-change disabled:opacity-50"
                      >
                        {isBusy ? "Fixing & Syncing..." : "Auto-Fix & Sync"}
                      </button>
                      <Link
                        href={`/dashboard/room-rate-mapping?channelConnectionId=${conn.id}`}
                        className="inline-flex items-center justify-center h-9 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md transition-colors duration-state-change"
                      >
                        Mappings
                      </Link>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditModal(conn)}
                        className="flex-1 inline-flex items-center justify-center h-9 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md transition-colors duration-state-change"
                      >
                        Configure
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleDisable(conn)}
                        className={`h-9 px-gutter-md rounded-control border border-border bg-surface-card font-label text-label-md transition-colors duration-state-change disabled:opacity-50 ${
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
                        className="flex-1 h-9 px-gutter-md rounded-control bg-primary-container text-primary hover:bg-primary hover:text-on-primary font-label text-label-md transition-colors duration-state-change disabled:opacity-50"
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

      {/* Connect / Configure Channel Modal */}
      {modalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ota-channel-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-4"
        >
          <div className="w-full max-w-2xl bg-surface-card border border-border rounded-card p-gutter-xl shadow-lg flex flex-col gap-gutter-xl">
            <div className="flex items-start justify-between border-b border-border pb-gutter-md">
              <div>
                <h2
                  id="ota-channel-modal-title"
                  className="font-section text-section-heading text-on-surface"
                >
                  {editingConnection
                    ? `Configure ${editingConnection.channelName}`
                    : "Connect New OTA Channel (Channex)"}
                </h2>
                <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                  Configure Channex property credentials, commission rate, and two-way inventory
                  sync.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-on-surface-muted hover:text-on-surface text-sm px-2 py-1 rounded-control"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="flex flex-col gap-gutter-lg">
              {!editingConnection && !showAdvanced ? (
                <div className="p-gutter-md rounded-control bg-primary-container/60 border border-primary/20">
                  <p className="font-label text-label-md text-on-primary-container">
                    1-Click Automatic Setup
                  </p>
                  <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                    Just choose your hotel and click Connect — VCONVENTION will automatically create
                    your hotel, room types, rates, and live room availability in Channex.
                  </p>
                </div>
              ) : null}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
                {!editingConnection && hotels.length > 1 ? (
                  <div className="flex flex-col gap-1.5 md:col-span-2">
                    <label htmlFor="ota-hotel-select" className="font-label text-label-md text-on-surface">
                      Hotel Property
                    </label>
                    <Select
                      id="ota-hotel-select"
                      value={formHotelId}
                      onChange={(e) => setFormHotelId(e.target.value)}
                      wrapperClassName="relative w-full"
                      className="w-full"
                    >
                      {hotels.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name} ({h.code})
                        </option>
                      ))}
                    </Select>
                  </div>
                ) : null}

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="ota-channel-select" className="font-label text-label-md text-on-surface">
                    OTA Channel
                  </label>
                  <Select
                    id="ota-channel-select"
                    value={formChannelCode}
                    disabled={Boolean(editingConnection)}
                    onChange={(e) => handleChannelSelectChange(e.target.value)}
                    wrapperClassName="relative w-full"
                    className="w-full"
                  >
                    {OTA_CHANNEL_CATALOG.map((item) => (
                      <option key={item.code} value={item.code}>
                        {item.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="ota-commission" className="font-label text-label-md text-on-surface">
                    OTA Commission (%)
                  </label>
                  <input
                    id="ota-commission"
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    required
                    value={formCommission}
                    onChange={(e) => setFormCommission(e.target.value)}
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              </div>

              {!editingConnection ? (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowAdvanced((prev) => !prev)}
                    className="font-supporting text-supporting-sm text-primary hover:underline"
                  >
                    {showAdvanced
                      ? "Hide Advanced Settings (use 1-click auto setup)"
                      : "Advanced Settings (enter custom Property ID / API key)"}
                  </button>
                </div>
              ) : null}

              {showAdvanced || editingConnection ? (
                <div className="flex flex-col gap-gutter-md pt-gutter-md border-t border-border">
                  <div className="p-gutter-md rounded-control bg-surface border border-border flex flex-col gap-gutter-sm">
                    <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                      <div>
                        <p className="font-label text-label-md text-on-surface">
                          Channex Property ID Helper
                        </p>
                        <p className="font-supporting text-supporting-sm text-on-surface-muted">
                          Auto-create this hotel in Channex or pick an existing Channex property.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-gutter-xs">
                        <button
                          type="button"
                          disabled={loadingChannexProps}
                          onClick={handlePullChannexProperties}
                          className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm disabled:opacity-50"
                        >
                          {loadingChannexProps ? "Loading..." : "Pick Existing"}
                        </button>
                        <button
                          type="button"
                          disabled={creatingChannexProp}
                          onClick={handleAutoCreateChannexProperty}
                          className="h-8 px-gutter-md rounded-control bg-primary-container text-primary hover:bg-primary hover:text-on-primary font-supporting text-supporting-sm transition-colors disabled:opacity-50"
                        >
                          {creatingChannexProp ? "Creating..." : "Auto-Create in Channex"}
                        </button>
                      </div>
                    </div>
                    {channexProps.length > 0 ? (
                      <Select
                        defaultValue=""
                        onChange={(e) => {
                          const pid = e.target.value;
                          if (!pid) return;
                          setFormChannexPropertyId(pid);
                          if (!formExternalPropertyId.trim() || formChannelCode === "CHX") {
                            setFormExternalPropertyId(pid);
                          }
                        }}
                        wrapperClassName="relative w-full"
                        className="h-9 w-full"
                      >
                        <option value="">Select an existing Channex property...</option>
                        {channexProps.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title} ({p.id})
                          </option>
                        ))}
                      </Select>
                    ) : null}
                    {modalNotice ? (
                      <p className="font-supporting text-supporting-sm text-primary">{modalNotice}</p>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="ota-ext-prop-id" className="font-label text-label-md text-on-surface">
                        Channel Hotel ID
                      </label>
                      <input
                        id="ota-ext-prop-id"
                        type="text"
                        required={showAdvanced || Boolean(editingConnection)}
                        value={formExternalPropertyId}
                        onChange={(e) => setFormExternalPropertyId(e.target.value)}
                        placeholder={
                          findCatalogChannel(formChannelCode)?.propertyIdPlaceholder ?? "BDC-90418"
                        }
                        className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="ota-channex-prop-id" className="font-label text-label-md text-on-surface">
                        Channex Property UUID (optional)
                      </label>
                      <input
                        id="ota-channex-prop-id"
                        type="text"
                        value={formChannexPropertyId}
                        onChange={(e) => setFormChannexPropertyId(e.target.value)}
                        placeholder="Leave blank to use Channel Hotel ID"
                        className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5 md:col-span-2">
                      <label htmlFor="ota-api-key" className="font-label text-label-md text-on-surface">
                        Channex API Key (optional — overrides server .env key)
                      </label>
                      <input
                        id="ota-api-key"
                        type="password"
                        value={formApiKey}
                        onChange={(e) => setFormApiKey(e.target.value)}
                        placeholder={
                          editingConnection?.hasApiKey
                            ? "•••••••• (stored encrypted — enter new key to rotate)"
                            : "Leave blank to use server CHANNEX_API_KEY"
                        }
                        className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md p-gutter-lg rounded-control bg-surface border border-border">
                <div>
                  <p className="font-label text-label-md text-on-surface">Two-Way Sync Status</p>
                  <p className="font-supporting text-supporting-sm text-on-surface-muted">
                    Disable to pause automatic rate &amp; inventory pushes to this OTA.
                  </p>
                </div>
                <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formIsSyncEnabled}
                    onChange={(e) => setFormIsSyncEnabled(e.target.checked)}
                    className="w-4 h-4 rounded border-border text-primary focus:ring-primary/30"
                  />
                  <span className="font-label text-label-md text-on-surface">
                    {formIsSyncEnabled ? "Enabled (Live Sync)" : "Paused"}
                  </span>
                </label>
              </div>

              <footer className="pt-gutter-md border-t border-border flex items-center justify-between gap-gutter-md">
                {editingConnection ? (
                  <button
                    type="button"
                    disabled={savingForm}
                    onClick={() => handleDeleteConnection(editingConnection)}
                    className="inline-flex items-center justify-center h-10 px-gutter-lg rounded-control border border-error/30 bg-error-container text-on-error-container hover:opacity-90 font-label text-label-md disabled:opacity-50"
                  >
                    Remove Channel
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-gutter-md">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="inline-flex items-center justify-center h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingForm}
                    className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md disabled:opacity-50"
                  >
                    {savingForm
                      ? "Connecting & Syncing..."
                      : editingConnection
                        ? "Save Connection"
                        : showAdvanced
                          ? "Save Connection"
                          : "Connect & Sync Automatically"}
                  </button>
                </div>
              </footer>
            </form>
          </div>
        </div>
      ) : null}
    </main>
  );
}
