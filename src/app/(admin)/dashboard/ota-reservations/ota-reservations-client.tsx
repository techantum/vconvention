"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { BrandingTheme } from "@/lib/branding/theme";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { Select } from "@/components/ui/select";
import {
  formatInr,
  formatIstDate,
  formatIstDateRange,
  formatIstDateTime,
  todayIsoDateIst,
} from "@/lib/utils/indian-format";

type HotelOption = {
  id: string;
  name: string;
  code: string;
};

type RoomOption = {
  id: string;
  roomNumber: string;
  floor: string;
  categoryId: string;
  categoryName?: string;
  status: string;
  availabilityState?: string;
  isActive: boolean;
};

type OtaReservationSyncState =
  | "synced"
  | "pending_mapping"
  | "modified"
  | "cancelled"
  | "error";

type OtaReservation = {
  id: string;
  hotelId: string;
  hotelName: string;
  channelConnectionId: string | null;
  allocationId: string | null;
  reservationCode: string | null;
  roomId: string | null;
  roomNumber: string | null;
  roomCategoryId: string | null;
  roomCategoryName: string | null;
  provider: string;
  channelName: string;
  externalBookingId: string;
  hotelBookingId: string | null;
  externalRevisionId: string;
  guestName: string;
  guestEmail: string | null;
  guestPhone: string | null;
  checkInDate: string;
  checkOutDate: string;
  adults: number;
  children: number;
  currency: string;
  grossAmount: number;
  commissionAmount: number;
  netAmount: number;
  paymentCollectionType: "ota_prepaid" | "pay_at_hotel";
  bookingStatus: "new" | "modified" | "cancelled";
  allocationStatus: string | null;
  syncState: OtaReservationSyncState;
  conflictMessage: string | null;
  acknowledgedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type OverviewSummary = {
  total: number;
  syncedConfirmed: number;
  pendingMapping: number;
  syncExceptions: number;
};

const EMPTY_SUMMARY: OverviewSummary = {
  total: 0,
  syncedConfirmed: 0,
  pendingMapping: 0,
  syncExceptions: 0,
};

function syncBadge(state: OtaReservationSyncState): { label: string; className: string } {
  switch (state) {
    case "synced":
      return { label: "Synced", className: "bg-emerald-50 text-emerald-700" };
    case "pending_mapping":
      return { label: "Pending Mapping", className: "bg-amber-50 text-amber-700" };
    case "modified":
      return { label: "Modified", className: "bg-blue-50 text-blue-700" };
    case "cancelled":
      return { label: "Cancelled", className: "bg-slate-100 text-slate-600" };
    case "error":
      return { label: "Sync Error", className: "bg-rose-50 text-rose-700" };
  }
}

function csvEscape(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  if (/[",\n]/.test(str)) return `"${str.replaceAll('"', '""')}"`;
  return str;
}

export function OtaReservationsClient({
  branding,
  userInitials,
}: {
  branding: BrandingTheme;
  userInitials: string;
}) {
  const [hotels, setHotels] = useState<HotelOption[]>([]);
  const [selectedHotelId, setSelectedHotelId] = useState<string>("all");
  const [reservations, setReservations] = useState<OtaReservation[]>([]);
  const [summary, setSummary] = useState<OverviewSummary>(EMPTY_SUMMARY);
  const [channels, setChannels] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [pulling, setPulling] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [channelFilter, setChannelFilter] = useState("all");
  const [syncStateFilter, setSyncStateFilter] = useState("all");

  // Detail modal
  const [viewing, setViewing] = useState<OtaReservation | null>(null);

  // Assign room modal
  const [assigning, setAssigning] = useState<OtaReservation | null>(null);
  const [allAssignRooms, setAllAssignRooms] = useState<RoomOption[]>([]);
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [selectedRoomId, setSelectedRoomId] = useState("");
  const [assignNotes, setAssignNotes] = useState("");
  const [assignError, setAssignError] = useState<string | null>(null);
  const [submittingAssign, setSubmittingAssign] = useState(false);

  const visibleAssignRooms = useMemo(() => {
    if (!assigning) return [];
    if (assigning.roomCategoryId && !showAllCategories) {
      return allAssignRooms.filter((r) => r.categoryId === assigning.roomCategoryId);
    }
    return allAssignRooms;
  }, [assigning, allAssignRooms, showAllCategories]);

  const fetchReservations = useCallback(async (hotelId: string) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (hotelId && hotelId !== "all") qs.set("hotelId", hotelId);
      const res = await fetch(`/api/ota/reservations${qs.toString() ? `?${qs}` : ""}`, {
        credentials: "same-origin",
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setReservations(json.data.reservations ?? []);
        setSummary(json.data.summary ?? EMPTY_SUMMARY);
        setChannels(json.data.channels ?? []);
      } else {
        setBanner({
          type: "error",
          text: json.error?.message ?? "Failed to load OTA reservations.",
        });
      }
    } catch {
      setBanner({ type: "error", text: "Failed to load OTA reservations." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function loadInitial() {
      const [hotelRes, resRes] = await Promise.all([
        fetch("/api/hotels?status=active", { credentials: "same-origin" }),
        fetch("/api/ota/reservations", { credentials: "same-origin" }),
      ]);
      const [hotelJson, resJson] = await Promise.all([hotelRes.json(), resRes.json()]);
      if (!active) return;

      if (hotelRes.ok && hotelJson.ok && Array.isArray(hotelJson.data?.hotels)) {
        setHotels(hotelJson.data.hotels as HotelOption[]);
      }
      if (resRes.ok && resJson.ok) {
        setReservations(resJson.data.reservations ?? []);
        setSummary(resJson.data.summary ?? EMPTY_SUMMARY);
        setChannels(resJson.data.channels ?? []);
      }
      setLoading(false);
    }
    void loadInitial();
    return () => {
      active = false;
    };
  }, []);

  const filteredReservations = useMemo(() => {
    return reservations.filter((r) => {
      if (channelFilter !== "all" && r.channelName.toLowerCase() !== channelFilter.toLowerCase()) {
        return false;
      }
      if (syncStateFilter !== "all" && r.syncState !== syncStateFilter) {
        return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hit =
          r.externalBookingId.toLowerCase().includes(q) ||
          (r.hotelBookingId?.toLowerCase().includes(q) ?? false) ||
          (r.reservationCode?.toLowerCase().includes(q) ?? false) ||
          r.guestName.toLowerCase().includes(q) ||
          r.channelName.toLowerCase().includes(q) ||
          r.hotelName.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [reservations, channelFilter, syncStateFilter, search]);

  async function handleHotelChange(nextHotelId: string) {
    setSelectedHotelId(nextHotelId);
    setChannelFilter("all");
    await fetchReservations(nextHotelId);
  }

  async function handlePullBookings() {
    setPulling(true);
    setBanner(null);
    try {
      const res = await fetch("/api/ota/reservations/pull", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(selectedHotelId !== "all" ? { hotelId: selectedHotelId } : {}),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setBanner({ type: "error", text: json.error?.message ?? "Failed to pull OTA bookings." });
        return;
      }
      const { fetched, ingested, mode, errors } = json.data as {
        fetched: number;
        ingested: number;
        mode: string;
        errors: string[];
      };
      setBanner({
        type: errors.length > 0 ? "error" : "success",
        text:
          errors.length > 0
            ? `Pulled ${fetched} revisions (${ingested} ingested, ${errors.length} failed: ${errors[0]}).`
            : mode === "simulated"
              ? "Channex API key not configured (simulated mode). Configure CHANNEX_API_KEY to pull live bookings."
              : `Channex feed synced: ${fetched} revision(s) checked, ${ingested} booking(s) ingested.`,
      });
      await fetchReservations(selectedHotelId);
    } catch {
      setBanner({ type: "error", text: "Network error while pulling OTA bookings." });
    } finally {
      setPulling(false);
    }
  }

  async function openAssignModal(resv: OtaReservation) {
    setAssigning(resv);
    setShowAllCategories(false);
    setSelectedRoomId("");
    setAssignNotes("");
    setAssignError(null);
    setLoadingRooms(true);
    try {
      const qs = new URLSearchParams({
        hotelId: resv.hotelId,
        startDate: resv.checkInDate,
        endDate: resv.checkOutDate,
      });
      const res = await fetch(`/api/room-availability?${qs.toString()}`, {
        credentials: "same-origin",
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        const list = (json.data.rooms ?? []) as RoomOption[];
        // Only show rooms actually available for the guest's stay dates (plus their currently assigned room)
        const freeRooms = list.filter(
          (r) =>
            r.isActive &&
            ((r.availabilityState ?? r.status) === "available" || r.id === resv.roomId),
        );
        freeRooms.sort((a, b) => {
          const aMatch = a.categoryId === resv.roomCategoryId ? 0 : 1;
          const bMatch = b.categoryId === resv.roomCategoryId ? 0 : 1;
          if (aMatch !== bMatch) return aMatch - bMatch;
          return a.roomNumber.localeCompare(b.roomNumber);
        });
        setAllAssignRooms(freeRooms);
        const matchingRooms = resv.roomCategoryId
          ? freeRooms.filter((r) => r.categoryId === resv.roomCategoryId)
          : freeRooms;
        setSelectedRoomId(matchingRooms[0]?.id ?? "");
      } else {
        setAllAssignRooms([]);
        setAssignError(json.error?.message ?? "Failed to load available rooms for these dates.");
      }
    } catch {
      setAllAssignRooms([]);
      setAssignError("Network error while checking room availability.");
    } finally {
      setLoadingRooms(false);
    }
  }

  async function handleAssignSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!assigning || !selectedRoomId) return;
    setSubmittingAssign(true);
    setAssignError(null);
    setBanner(null);
    try {
      const res = await fetch(`/api/ota/reservations/${assigning.id}/assign`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: selectedRoomId,
          notes: assignNotes.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setAssignError(json.error?.message ?? "Failed to assign room.");
        return;
      }
      setAssigning(null);
      setBanner({
        type: "success",
        text: `Assigned Room ${json.data.roomNumber} to ${assigning.guestName} (${assigning.externalBookingId}).`,
      });
      await fetchReservations(selectedHotelId);
    } catch {
      setAssignError("Network error while assigning room.");
    } finally {
      setSubmittingAssign(false);
    }
  }

  async function handleRetrySync(resv: OtaReservation) {
    setRetryingId(resv.id);
    setBanner(null);
    try {
      const res = await fetch(`/api/ota/reservations/${resv.id}/retry`, {
        method: "POST",
        credentials: "same-origin",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setBanner({ type: "error", text: json.error?.message ?? "Retry sync failed." });
        return;
      }
      setBanner({
        type: json.data.overbooked ? "error" : "success",
        text: json.data.overbooked
          ? `Retry completed for ${resv.externalBookingId}, but no free room is available in the mapped category. Use Assign Room to allocate manually.`
          : `Re-synced and acknowledged ${resv.externalBookingId}.`,
      });
      await fetchReservations(selectedHotelId);
    } catch {
      setBanner({ type: "error", text: "Network error while retrying OTA sync." });
    } finally {
      setRetryingId(null);
    }
  }

  function handleExportCsv() {
    const headers = [
      "OTA Booking ID",
      "Hotel Booking ID",
      "Channel",
      "Guest Name",
      "Hotel",
      "Room Category",
      "Room Number",
      "Check-In",
      "Check-Out",
      "Currency",
      "Gross Amount (INR)",
      "Commission (INR)",
      "Net Payout (INR)",
      "Payment Type",
      "Sync Status",
    ];
    const rows = filteredReservations.map((r) => [
      r.externalBookingId,
      r.hotelBookingId ?? r.reservationCode ?? "Pending",
      r.channelName,
      r.guestName,
      r.hotelName,
      r.roomCategoryName ?? "Unmapped",
      r.roomNumber ?? "",
      r.checkInDate,
      r.checkOutDate,
      "INR",
      r.grossAmount.toFixed(2),
      r.commissionAmount.toFixed(2),
      r.netAmount.toFixed(2),
      r.paymentCollectionType === "ota_prepaid" ? "Prepaid OTA" : "Pay at Hotel",
      syncBadge(r.syncState).label,
    ]);
    const csv = [headers, ...rows].map((row) => row.map(csvEscape).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ota-reservations-${todayIsoDateIst()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <DashboardShell
      branding={branding}
      activeHref="/dashboard/ota-reservations"
      userInitials={userInitials}
    >
      <div className="mx-auto w-full max-w-7xl space-y-6 p-6">
        {/* Page Header */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-on-surface">
              OTA Reservations
            </h1>
            <p className="mt-1 text-sm text-on-surface-muted">
              Track real-time incoming OTA bookings, net payouts, room assignments, and sync
              exceptions.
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
                  {h.name} ({h.code})
                </option>
              ))}
            </Select>

            <button
              type="button"
              disabled={filteredReservations.length === 0}
              onClick={handleExportCsv}
              className="inline-flex h-10 items-center gap-2 rounded-control border border-border bg-surface-card px-4 text-sm font-medium text-on-surface hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50"
            >
              Export OTA Report
            </button>

            <button
              type="button"
              disabled={pulling}
              onClick={() => void handlePullBookings()}
              className="inline-flex h-10 items-center gap-2 rounded-control bg-primary px-4 text-sm font-medium text-on-primary hover:opacity-90 disabled:opacity-50"
            >
              {pulling ? "Pulling..." : "Pull OTA Bookings"}
            </button>
          </div>
        </div>

        {/* Status Banner */}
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
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-card border border-border bg-surface-card p-5">
            <p className="text-xs font-medium text-on-surface-muted">OTA Bookings</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-on-surface">
              {summary.total}
            </p>
            <p className="mt-1 text-xs text-emerald-700">Synced via Channex channel hub</p>
          </div>

          <div className="rounded-card border border-border bg-surface-card p-5">
            <p className="text-xs font-medium text-on-surface-muted">Synced &amp; Confirmed</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-on-surface">
              {summary.syncedConfirmed}
            </p>
            <p className="mt-1 text-xs text-on-surface-muted">Auto-assigned &amp; confirmed</p>
          </div>

          <div className="rounded-card border border-border bg-surface-card p-5">
            <p className="text-xs font-medium text-on-surface-muted">Pending Mapping</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-on-surface">
              {summary.pendingMapping}
            </p>
            <p className="mt-1 text-xs text-amber-700">Needs front-desk room assignment</p>
          </div>

          <div className="rounded-card border border-border bg-surface-card p-5">
            <p className="text-xs font-medium text-on-surface-muted">Sync Exceptions</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-on-surface">
              {summary.syncExceptions}
            </p>
            <p
              className={`mt-1 text-xs ${summary.syncExceptions > 0 ? "text-rose-700" : "text-emerald-700"}`}
            >
              {summary.syncExceptions > 0
                ? "Unacknowledged or overbooked"
                : "No open sync exceptions"}
            </p>
          </div>
        </div>

        {/* Table Card */}
        <div className="rounded-card border border-border bg-surface-card">
          {/* Filters Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search OTA ref, ID, or guest..."
              aria-label="Search OTA reservations"
              className="h-10 w-full max-w-xs rounded-control border border-border bg-surface px-3 text-sm text-on-surface placeholder:text-on-surface-muted"
            />

            <div className="flex flex-wrap items-center gap-3">
              <Select
                aria-label="Filter by Channel"
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value)}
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
                value={syncStateFilter}
                onChange={(e) => setSyncStateFilter(e.target.value)}
                className="text-sm"
              >
                <option value="all">All Sync States</option>
                <option value="synced">Synced</option>
                <option value="pending_mapping">Pending Mapping</option>
                <option value="modified">Modified</option>
                <option value="cancelled">Cancelled</option>
                <option value="error">Sync Error</option>
              </Select>
            </div>
          </div>

          {/* Table */}
          {loading ? (
            <div className="p-10 text-center text-sm text-on-surface-muted">
              Loading OTA reservations...
            </div>
          ) : filteredReservations.length === 0 ? (
            <div className="p-10 text-center">
              <h2 className="text-base font-semibold text-on-surface">
                {reservations.length === 0
                  ? "No OTA reservations synced yet"
                  : "No reservations match your current filters"}
              </h2>
              <p className="mx-auto mt-1 max-w-md text-sm text-on-surface-muted">
                {reservations.length === 0
                  ? "Connect a Channex property and click Pull OTA Bookings, or register your webhook URL to receive bookings in real time."
                  : "Try clearing the search term or switching channel / status filters."}
              </p>
              {reservations.length === 0 ? (
                <div className="mt-4 flex justify-center gap-3">
                  <Link
                    href="/dashboard/channel-connections"
                    className="inline-flex h-10 items-center rounded-control border border-border px-4 text-sm font-medium text-on-surface hover:bg-surface-muted"
                  >
                    Channel Connections
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handlePullBookings()}
                    className="inline-flex h-10 items-center rounded-control bg-primary px-4 text-sm font-medium text-on-primary hover:opacity-90"
                  >
                    Pull OTA Bookings
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-surface text-xs uppercase text-on-surface-muted">
                  <tr>
                    <th className="whitespace-nowrap px-4 py-3">OTA Booking ID</th>
                    <th className="whitespace-nowrap px-4 py-3">Hotel Booking ID</th>
                    <th className="whitespace-nowrap px-4 py-3">Channel</th>
                    <th className="whitespace-nowrap px-4 py-3">Guest Name</th>
                    <th className="whitespace-nowrap px-4 py-3">Hotel &amp; Category</th>
                    <th className="whitespace-nowrap px-4 py-3">Stay Dates</th>
                    <th className="whitespace-nowrap px-4 py-3">Gross / Net Payout</th>
                    <th className="whitespace-nowrap px-4 py-3">Payment Type</th>
                    <th className="whitespace-nowrap px-4 py-3">Sync Status</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredReservations.map((r) => {
                    const badge = syncBadge(r.syncState);
                    const isRetrying = retryingId === r.id;

                    return (
                      <tr key={r.id} className="hover:bg-surface/60">
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-medium text-on-surface">
                          {r.externalBookingId}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-medium">
                          {r.hotelBookingId ?? r.reservationCode ? (
                            <span className="text-primary">
                              {r.hotelBookingId ?? r.reservationCode}
                            </span>
                          ) : (
                            <span className="text-on-surface-muted">Pending</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-on-surface">
                          {r.channelName}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-on-surface">
                          {r.guestName}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-on-surface-muted">
                          {r.hotelName} • {r.roomCategoryName ?? "Unmapped"}
                          {r.roomNumber ? ` (#${r.roomNumber})` : ""}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 tabular-nums text-on-surface-muted">
                          {formatIstDateRange(r.checkInDate, r.checkOutDate)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                          <p className="font-medium text-on-surface">
                            {formatInr(r.grossAmount)}
                          </p>
                          <p className="text-xs text-on-surface-muted">
                            Net: {formatInr(r.netAmount)}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-on-surface-muted">
                          {r.paymentCollectionType === "ota_prepaid"
                            ? "Prepaid OTA"
                            : "Pay at Hotel"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            {r.syncState === "pending_mapping" ? (
                              <button
                                type="button"
                                onClick={() => void openAssignModal(r)}
                                className="h-8 rounded-control bg-primary px-3 text-xs font-medium text-on-primary hover:opacity-90"
                              >
                                Assign Room
                              </button>
                            ) : r.syncState === "error" ? (
                              <>
                                {!r.allocationId ? (
                                  <button
                                    type="button"
                                    onClick={() => void openAssignModal(r)}
                                    className="h-8 rounded-control border border-border px-2.5 text-xs font-medium text-on-surface hover:bg-surface-muted"
                                  >
                                    Assign
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  disabled={isRetrying}
                                  onClick={() => void handleRetrySync(r)}
                                  className="h-8 rounded-control bg-primary/10 px-3 text-xs font-medium text-primary hover:bg-primary/20 disabled:opacity-50"
                                >
                                  {isRetrying ? "Retrying..." : "Retry Sync"}
                                </button>
                              </>
                            ) : null}

                            <button
                              type="button"
                              onClick={() => setViewing(r)}
                              className="h-8 rounded-control border border-border bg-surface-card px-3 text-xs font-medium text-on-surface hover:bg-surface-muted"
                            >
                              View
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Footer count */}
          <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-on-surface-muted">
            <span>
              Showing {filteredReservations.length} of {reservations.length} OTA reservation
              {reservations.length === 1 ? "" : "s"}
            </span>
            <Link href="/dashboard/room-rate-mapping" className="font-medium text-primary hover:underline">
              Manage Room &amp; Rate Mapping →
            </Link>
          </div>
        </div>
      </div>

      {/* View Details Modal */}
      {viewing ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-card border border-border bg-surface-card p-6 shadow-lg">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-on-surface">{viewing.guestName}</h2>
                <p className="font-mono text-xs text-on-surface-muted">
                  OTA Ref: {viewing.externalBookingId} • Revision: {viewing.externalRevisionId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewing(null)}
                className="text-sm text-on-surface-muted hover:text-on-surface"
              >
                ✕
              </button>
            </div>

            {viewing.conflictMessage ? (
              <div className="mt-4 rounded-control border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
                {viewing.conflictMessage}
              </div>
            ) : null}

            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4 text-sm">
              <div>
                <dt className="text-xs text-on-surface-muted">OTA Booking ID</dt>
                <dd className="font-mono text-xs font-medium text-on-surface">
                  {viewing.externalBookingId}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-muted">Hotel Booking ID</dt>
                <dd className="font-mono text-xs font-medium text-primary">
                  {viewing.hotelBookingId ?? viewing.reservationCode ?? "Pending"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-muted">Channel</dt>
                <dd className="font-medium text-on-surface">{viewing.channelName}</dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-muted">Hotel &amp; Category</dt>
                <dd className="font-medium text-on-surface">
                  {viewing.hotelName} • {viewing.roomCategoryName ?? "Unmapped"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-muted">Assigned Room</dt>
                <dd className="font-medium text-on-surface">
                  {viewing.roomNumber ? `Room ${viewing.roomNumber}` : "Not assigned"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-muted">Stay Dates (IST)</dt>
                <dd className="font-medium text-on-surface">
                  {formatIstDate(viewing.checkInDate)} → {formatIstDate(viewing.checkOutDate)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-muted">Guests</dt>
                <dd className="font-medium text-on-surface">
                  {viewing.adults} Adult{viewing.adults === 1 ? "" : "s"}
                  {viewing.children > 0 ? `, ${viewing.children} Child` : ""}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-muted">Gross / Commission / Net (INR)</dt>
                <dd className="font-medium text-on-surface">
                  {formatInr(viewing.grossAmount)} / {formatInr(viewing.commissionAmount)} /{" "}
                  {formatInr(viewing.netAmount)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-on-surface-muted">Channex Ack (IST)</dt>
                <dd className="font-medium text-on-surface">
                  {viewing.acknowledgedAt
                    ? formatIstDateTime(viewing.acknowledgedAt)
                    : "Pending acknowledgement"}
                </dd>
              </div>
              {viewing.guestEmail ? (
                <div>
                  <dt className="text-xs text-on-surface-muted">Guest Email</dt>
                  <dd className="truncate text-on-surface">{viewing.guestEmail}</dd>
                </div>
              ) : null}
              {viewing.guestPhone ? (
                <div>
                  <dt className="text-xs text-on-surface-muted">Guest Phone</dt>
                  <dd className="text-on-surface">{viewing.guestPhone}</dd>
                </div>
              ) : null}
            </dl>

            <div className="mt-6 flex justify-end gap-2">
              {viewing.bookingStatus !== "cancelled" ? (
                <button
                  type="button"
                  onClick={() => {
                    const target = viewing;
                    setViewing(null);
                    void openAssignModal(target);
                  }}
                  className="h-9 rounded-control border border-border px-4 text-xs font-medium text-on-surface hover:bg-surface-muted"
                >
                  {viewing.roomNumber ? "Reassign Room" : "Assign Room"}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setViewing(null)}
                className="h-9 rounded-control bg-primary px-4 text-xs font-medium text-on-primary hover:opacity-90"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Assign Room Modal */}
      {assigning ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-card border border-border bg-surface-card p-6 shadow-lg">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-on-surface">Assign Physical Room</h2>
              <button
                type="button"
                onClick={() => setAssigning(null)}
                className="text-sm text-on-surface-muted hover:text-on-surface"
              >
                ✕
              </button>
            </div>
            <p className="mt-1 text-xs text-on-surface-muted">
              {assigning.guestName} • {assigning.externalBookingId} (
              {formatIstDateRange(assigning.checkInDate, assigning.checkOutDate)})
            </p>

            <div className="mt-3 flex items-center justify-between rounded-control border border-border bg-surface px-3 py-2 text-xs">
              <span className="text-on-surface-muted">Customer&apos;s Chosen Room Type</span>
              <span className="font-semibold text-on-surface">
                {assigning.roomCategoryName ?? "Unmapped OTA Room Type"}
              </span>
            </div>

            <form onSubmit={handleAssignSubmit} className="mt-4 space-y-4">
              {assignError ? (
                <div
                  role="alert"
                  className="rounded-control border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900"
                >
                  {assignError}
                </div>
              ) : null}
              <div>
                <label className="block text-xs font-medium text-on-surface-muted">
                  {assigning.roomCategoryName && !showAllCategories
                    ? `Select ${assigning.roomCategoryName} Room`
                    : "Select Room"}
                </label>
                {loadingRooms ? (
                  <p className="mt-2 text-xs text-on-surface-muted">Loading matching rooms...</p>
                ) : visibleAssignRooms.length === 0 ? (
                  <p className="mt-2 text-xs text-amber-700">
                    {assigning.roomCategoryName && !showAllCategories
                      ? `No free rooms available in "${assigning.roomCategoryName}" for these dates. Enable "Show other room categories" below to upgrade or override.`
                      : "No free rooms available in this hotel for these stay dates."}
                  </p>
                ) : (
                  <Select
                    required
                    value={selectedRoomId}
                    onChange={(e) => setSelectedRoomId(e.target.value)}
                    wrapperClassName="relative mt-1 w-full"
                    className="w-full bg-surface text-sm"
                  >
                    {visibleAssignRooms.map((room) => (
                      <option key={room.id} value={room.id}>
                        Room {room.roomNumber} (Floor {room.floor}
                        {room.categoryName ? ` • ${room.categoryName}` : ""})
                      </option>
                    ))}
                  </Select>
                )}

                {assigning.roomCategoryId ? (
                  <label className="mt-2.5 flex items-center gap-2 text-xs text-on-surface-muted cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showAllCategories}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setShowAllCategories(checked);
                        const nextList = checked
                          ? allAssignRooms
                          : allAssignRooms.filter((r) => r.categoryId === assigning.roomCategoryId);
                        setSelectedRoomId(nextList[0]?.id ?? "");
                      }}
                      className="h-3.5 w-3.5 rounded border-border"
                    />
                    Show other room categories (upgrade / override)
                  </label>
                ) : null}
              </div>

              <div>
                <label className="block text-xs font-medium text-on-surface-muted">
                  Assignment Notes (optional)
                </label>
                <input
                  type="text"
                  value={assignNotes}
                  onChange={(e) => setAssignNotes(e.target.value)}
                  placeholder="e.g. Front-desk manual allocation"
                  className="mt-1 h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-on-surface"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAssigning(null)}
                  className="h-9 rounded-control border border-border px-4 text-xs font-medium text-on-surface hover:bg-surface-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingAssign || !selectedRoomId}
                  className="h-9 rounded-control bg-primary px-4 text-xs font-medium text-on-primary hover:opacity-90 disabled:opacity-50"
                >
                  {submittingAssign ? "Assigning..." : "Confirm Room Assignment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </DashboardShell>
  );
}
