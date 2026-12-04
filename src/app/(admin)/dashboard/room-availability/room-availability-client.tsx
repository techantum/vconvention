"use client";

import { useCallback, useEffect, useState } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import {
  OtaSyncStatusBadge,
  RoomStatusBadge,
  extractApiError,
} from "@/components/rooms/room-badges";
import {
  ALLOCATION_SOURCES,
  ROOM_BLOCK_REASONS,
  ROOM_BLOCK_REASON_LABELS,
  addDaysIso,
  todayIsoDate,
  type AllocationSource,
  type RoomAvailabilityState,
  type RoomBlockReason,
  type RoomStatus,
} from "@/lib/rooms/rules";

type HotelOption = {
  id: string;
  name: string;
  code: string;
};

type CategoryOption = {
  id: string;
  hotelId: string;
  name: string;
  code: string;
};

type CategoryBreakdown = {
  categoryId: string;
  categoryName: string;
  categoryCode: string;
  baseRate: string;
  totalRooms: number;
  available: number;
  reserved: number;
  occupied: number;
  blocked: number;
  unavailable: number;
};

type AvailabilityRoom = {
  id: string;
  hotelId: string;
  hotelName: string;
  categoryId: string;
  categoryName: string;
  categoryCode: string;
  categoryBaseRate: string;
  roomNumber: string;
  floor: string;
  location: string | null;
  status: RoomStatus;
  availabilityState: RoomAvailabilityState;
  overlappingBlocks: Array<{
    id: string;
    reason: RoomBlockReason;
    startDate: string;
    endDate: string;
  }>;
  overlappingAllocations: Array<{
    id: string;
    reservationCode: string;
    guestName: string;
    source: AllocationSource;
    channelName: string | null;
    checkInDate: string;
    checkOutDate: string;
    status: string;
  }>;
};

type OtaSyncLogRow = {
  id: string;
  hotelId: string;
  channelName: string;
  triggerEvent: string;
  status: "success" | "failed" | "conflict" | "pending";
  categoryName: string | null;
  roomNumber: string | null;
  centralAvailableCount: number;
  otaReportedCount: number | null;
  conflictDetails: string | null;
  conflictStatus: "open" | "resolved" | "ignored" | null;
  createdAt: string;
};

type AvailabilityPayload = {
  isSuperAdmin: boolean;
  hotels: HotelOption[];
  selectedHotelId: string | null;
  startDate: string;
  endDate: string;
  totals: {
    total: number;
    available: number;
    reserved: number;
    occupied: number;
    blocked: number;
    cleaning: number;
    maintenance: number;
  };
  floors: string[];
  categories: CategoryOption[];
  categoryBreakdown: CategoryBreakdown[];
  rooms: AvailabilityRoom[];
  otaSyncLogs: OtaSyncLogRow[];
  openConflictsCount: number;
  permissions: {
    canAllocate: boolean;
    canManageBlocks: boolean;
    canResyncOta: boolean;
  };
};

type Props = {
  companyName: string;
  logoUrl: string | null;
  userName?: string | null;
};

export function RoomAvailabilityClient({ companyName, logoUrl, userName }: Props) {
  const [data, setData] = useState<AvailabilityPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; ok: boolean } | null>(null);

  // Filters
  const [selectedHotelId, setSelectedHotelId] = useState("");
  const [startDate, setStartDate] = useState(() => todayIsoDate());
  const [endDate, setEndDate] = useState(() => addDaysIso(todayIsoDate(), 1));
  const [categoryFilter, setCategoryFilter] = useState("");
  const [floorFilter, setFloorFilter] = useState("");
  const [stateFilter, setStateFilter] = useState<string>("");

  // Allocate modal
  const [allocateRoom, setAllocateRoom] = useState<AvailabilityRoom | null>(null);
  const [resCode, setResCode] = useState("");
  const [guestName, setGuestName] = useState("");
  const [allocSource, setAllocSource] = useState<AllocationSource>("walk_in");
  const [channelName, setChannelName] = useState("");
  const [allocCheckIn, setAllocCheckIn] = useState("");
  const [allocCheckOut, setAllocCheckOut] = useState("");
  const [allocStatus, setAllocStatus] = useState<"confirmed" | "checked_in">("confirmed");
  const [allocNotes, setAllocNotes] = useState("");
  const [allocSubmitting, setAllocSubmitting] = useState(false);
  const [allocError, setAllocError] = useState<string | null>(null);

  // Block modal
  const [blockRoom, setBlockRoom] = useState<AvailabilityRoom | null>(null);
  const [blockReason, setBlockReason] = useState<RoomBlockReason>("maintenance");
  const [blockStart, setBlockStart] = useState("");
  const [blockEnd, setBlockEnd] = useState("");
  const [blockRemarks, setBlockRemarks] = useState("");
  const [blockSubmitting, setBlockSubmitting] = useState(false);
  const [blockError, setBlockError] = useState<string | null>(null);

  // OTA resync
  const [resyncing, setResyncing] = useState(false);

  const showToast = useCallback((message: string, ok = true) => {
    setToast({ message, ok });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3500);
  }, []);

  const fetchAvailability = useCallback(async () => {
    if (endDate <= startDate) {
      setError("Check-out date must be after check-in date.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ startDate, endDate });
      if (selectedHotelId) params.set("hotelId", selectedHotelId);
      if (categoryFilter) params.set("categoryId", categoryFilter);
      if (floorFilter) params.set("floor", floorFilter);
      if (stateFilter) params.set("state", stateFilter);

      const res = await fetch(`/api/room-availability?${params.toString()}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      const body = await res.json();
      if (!res.ok || !body.ok) {
        throw new Error(extractApiError(body, "Failed to load room availability."));
      }
      setData(body.data as AvailabilityPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load room availability.");
    } finally {
      setLoading(false);
    }
  }, [selectedHotelId, startDate, endDate, categoryFilter, floorFilter, stateFilter]);

  useEffect(() => {
    void fetchAvailability();
  }, [fetchAvailability]);

  function openAllocateModal(room: AvailabilityRoom) {
    setAllocateRoom(room);
    setResCode(`VC-${Math.floor(100000 + Math.random() * 900000)}`);
    setGuestName("");
    setAllocSource("walk_in");
    setChannelName("");
    setAllocCheckIn(startDate);
    setAllocCheckOut(endDate);
    setAllocStatus("confirmed");
    setAllocNotes("");
    setAllocError(null);
  }

  async function handleAllocateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!allocateRoom) return;
    setAllocError(null);

    if (allocCheckOut <= allocCheckIn) {
      setAllocError("Check-out date must be after check-in date.");
      return;
    }

    setAllocSubmitting(true);
    try {
      const res = await fetch("/api/room-allocations", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId: allocateRoom.hotelId,
          roomId: allocateRoom.id,
          reservationCode: resCode.trim(),
          guestName: guestName.trim(),
          source: allocSource,
          channelName: allocSource === "ota" ? channelName.trim() || "OTA Partner" : null,
          checkInDate: allocCheckIn,
          checkOutDate: allocCheckOut,
          status: allocStatus,
          notes: allocNotes.trim() || null,
        }),
      });
      const body = await res.json();
      if (!res.ok || !body.ok) {
        throw new Error(extractApiError(body, "Failed to allocate room."));
      }
      const roomNum = allocateRoom.roomNumber;
      setAllocateRoom(null);
      showToast(`Room ${roomNum} allocated to ${resCode.trim()} and OTA availability updated.`);
      await fetchAvailability();
    } catch (err) {
      setAllocError(err instanceof Error ? err.message : "Failed to allocate room.");
    } finally {
      setAllocSubmitting(false);
    }
  }

  function openBlockModal(room: AvailabilityRoom) {
    setBlockRoom(room);
    setBlockReason("maintenance");
    setBlockStart(startDate);
    setBlockEnd(startDate);
    setBlockRemarks("");
    setBlockError(null);
  }

  async function handleBlockSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!blockRoom) return;
    setBlockError(null);

    if (blockEnd < blockStart) {
      setBlockError("End date must be on or after start date.");
      return;
    }

    setBlockSubmitting(true);
    try {
      const res = await fetch("/api/room-blocks", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId: blockRoom.hotelId,
          roomId: blockRoom.id,
          reason: blockReason,
          startDate: blockStart,
          endDate: blockEnd,
          remarks: blockRemarks.trim() || null,
        }),
      });
      const body = await res.json();
      if (!res.ok || !body.ok) {
        throw new Error(extractApiError(body, "Failed to block room."));
      }
      const roomNum = blockRoom.roomNumber;
      setBlockRoom(null);
      showToast(`Room ${roomNum} blocked (${blockStart} to ${blockEnd}).`);
      await fetchAvailability();
    } catch (err) {
      setBlockError(err instanceof Error ? err.message : "Failed to block room.");
    } finally {
      setBlockSubmitting(false);
    }
  }

  async function handleOtaResync(resolveConflictId?: string) {
    const targetHotelId = selectedHotelId || data?.selectedHotelId || data?.hotels[0]?.id;
    if (!targetHotelId) {
      showToast("Select a hotel organisation to resynchronise OTA inventory.", false);
      return;
    }
    setResyncing(true);
    try {
      const res = await fetch("/api/ota-sync", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId: targetHotelId,
          channelName: "All Connected OTAs",
          resolveConflictId,
        }),
      });
      const body = await res.json();
      if (!res.ok || !body.ok) {
        throw new Error(extractApiError(body, "OTA resynchronisation failed."));
      }
      showToast(
        resolveConflictId
          ? "Conflict resolved and central inventory pushed to OTA."
          : "Central room availability recalculated and synced to OTAs.",
      );
      await fetchAvailability();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "OTA resynchronisation failed.", false);
    } finally {
      setResyncing(false);
    }
  }

  return (
    <DashboardShell
      activeHref="/dashboard/room-availability"
      companyName={companyName}
      logoUrl={logoUrl}
      userName={userName}
    >
      {toast ? (
        <div
          role="status"
          className={`fixed right-6 bottom-6 z-50 rounded-control border px-4 py-3 text-sm font-medium shadow-md ${
            toast.ok
              ? "border-success/30 bg-success-container text-on-success-container"
              : "border-error/30 bg-error-container text-on-error-container"
          }`}
        >
          {toast.message}
        </div>
      ) : null}

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-on-surface">Room Availability</h1>
          <p className="mt-1 text-sm text-on-surface-muted">
            Live date-range availability calculated from physical inventory, confirmed reservations, and active maintenance blocks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {data?.isSuperAdmin && data.hotels.length > 0 ? (
            <select
              aria-label="Select Hotel Organisation"
              value={selectedHotelId}
              onChange={(e) => {
                setSelectedHotelId(e.target.value);
                setCategoryFilter("");
                setFloorFilter("");
              }}
              className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
            >
              <option value="">All Hotel Organisations ({data.hotels.length})</option>
              {data.hotels.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({h.code})
                </option>
              ))}
            </select>
          ) : null}

          <a
            href="/dashboard/room-inventory"
            className="inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface-card px-4 text-sm font-medium text-on-surface hover:bg-surface-muted"
          >
            Room Inventory
          </a>

          {data?.permissions.canResyncOta ? (
            <button
              type="button"
              disabled={resyncing}
              onClick={() => void handleOtaResync()}
              className="inline-flex h-10 items-center justify-center rounded-control bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover disabled:opacity-60"
            >
              {resyncing ? "Syncing..." : "Resync OTA Availability"}
            </button>
          ) : null}
        </div>
      </div>

      {/* Date Range & Filter Bar */}
      <section className="rounded-card border border-border bg-surface-card p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-on-surface-muted">Check-In Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                const nextStart = e.target.value;
                setStartDate(nextStart);
                if (nextStart && endDate <= nextStart) {
                  setEndDate(addDaysIso(nextStart, 1));
                }
              }}
              className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-on-surface-muted">Check-Out Date</label>
            <input
              type="date"
              value={endDate}
              min={addDaysIso(startDate, 1)}
              onChange={(e) => setEndDate(e.target.value)}
              className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-on-surface-muted">Category</label>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
            >
              <option value="">All Categories</option>
              {(data?.categories ?? []).map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-on-surface-muted">Floor</label>
            <select
              value={floorFilter}
              onChange={(e) => setFloorFilter(e.target.value)}
              className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
            >
              <option value="">All Floors</option>
              {(data?.floors ?? []).map((fl) => (
                <option key={fl} value={fl}>
                  {fl}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-on-surface-muted">Availability State</label>
            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
            >
              <option value="">All States</option>
              <option value="available">Available</option>
              <option value="reserved">Reserved</option>
              <option value="occupied">Occupied</option>
              <option value="blocked">Blocked</option>
              <option value="cleaning">Cleaning</option>
              <option value="maintenance">Maintenance</option>
            </select>
          </div>
        </div>
      </section>

      {/* Category Availability Summary Cards */}
      {data && data.categoryBreakdown.length > 0 ? (
        <section aria-label="Availability by Category" className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {data.categoryBreakdown.map((cat) => (
            <div
              key={cat.categoryId}
              className="rounded-card border border-border bg-surface-card p-4"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-on-surface">{cat.categoryName}</h2>
                  <p className="text-xs text-on-surface-muted">
                    {cat.categoryCode} • ₹{cat.baseRate}/night
                  </p>
                </div>
                <span className="rounded-full bg-success-container px-2.5 py-0.5 text-xs font-semibold text-on-success-container tabular-nums">
                  {cat.available} Available
                </span>
              </div>
              <div className="mt-4 grid grid-cols-4 gap-2 border-t border-border pt-3 text-center text-xs">
                <div>
                  <div className="font-semibold text-on-surface tabular-nums">{cat.totalRooms}</div>
                  <div className="text-[11px] text-on-surface-muted">Total</div>
                </div>
                <div>
                  <div className="font-semibold text-primary tabular-nums">{cat.reserved}</div>
                  <div className="text-[11px] text-on-surface-muted">Reserved</div>
                </div>
                <div>
                  <div className="font-semibold text-blue-600 tabular-nums">{cat.occupied}</div>
                  <div className="text-[11px] text-on-surface-muted">Occupied</div>
                </div>
                <div>
                  <div className="font-semibold text-rose-600 tabular-nums">
                    {cat.blocked + cat.unavailable}
                  </div>
                  <div className="text-[11px] text-on-surface-muted">Blocked</div>
                </div>
              </div>
            </div>
          ))}
        </section>
      ) : null}

      {/* Room Availability Table */}
      <section className="overflow-hidden rounded-card border border-border bg-surface-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold text-on-surface">
            Room-by-Room Availability ({startDate} → {endDate})
          </h2>
          {data ? (
            <div className="flex flex-wrap items-center gap-3 text-xs text-on-surface-muted tabular-nums">
              <span>Total: {data.totals.total}</span>
              <span className="text-emerald-700 font-medium">Available: {data.totals.available}</span>
              <span className="text-primary font-medium">Reserved: {data.totals.reserved}</span>
              <span className="text-blue-700 font-medium">Occupied: {data.totals.occupied}</span>
              <span className="text-rose-700 font-medium">Blocked: {data.totals.blocked}</span>
            </div>
          ) : null}
        </div>

        {error ? (
          <div className="p-8 text-center text-sm text-on-error-container">{error}</div>
        ) : loading && !data ? (
          <div className="p-10 text-center text-sm text-on-surface-muted">
            Calculating availability...
          </div>
        ) : (data?.rooms.length ?? 0) === 0 ? (
          <div className="p-10 text-center text-sm text-on-surface-muted">
            No rooms found for the selected date range and filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead className="border-b border-border bg-surface">
                <tr>
                  <th className="px-4 py-3 text-xs font-medium text-on-surface-muted">Room No.</th>
                  <th className="px-4 py-3 text-xs font-medium text-on-surface-muted">Category</th>
                  <th className="px-4 py-3 text-xs font-medium text-on-surface-muted">Floor</th>
                  <th className="px-4 py-3 text-xs font-medium text-on-surface-muted">Window State</th>
                  <th className="px-4 py-3 text-xs font-medium text-on-surface-muted">Allocations / Blocks</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-on-surface-muted">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data?.rooms.map((room) => (
                  <tr key={room.id} className="hover:bg-surface">
                    <td className="px-4 py-3 text-sm font-semibold text-primary tabular-nums">
                      {room.roomNumber}
                    </td>
                    <td className="px-4 py-3 text-sm text-on-surface">
                      {room.categoryName}
                    </td>
                    <td className="px-4 py-3 text-sm text-on-surface-muted">{room.floor}</td>
                    <td className="px-4 py-3">
                      <RoomStatusBadge status={room.availabilityState} />
                    </td>
                    <td className="px-4 py-3 text-xs text-on-surface-muted">
                      {room.overlappingBlocks.length > 0 ? (
                        <div>
                          Blocked ({ROOM_BLOCK_REASON_LABELS[room.overlappingBlocks[0].reason]}):{" "}
                          {room.overlappingBlocks[0].startDate} to {room.overlappingBlocks[0].endDate}
                        </div>
                      ) : room.overlappingAllocations.length > 0 ? (
                        <div>
                          {room.overlappingAllocations[0].reservationCode} —{" "}
                          {room.overlappingAllocations[0].guestName} (
                          {room.overlappingAllocations[0].source})
                        </div>
                      ) : (
                        <span>Open for booking</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {data.permissions.canAllocate && room.availabilityState === "available" ? (
                          <button
                            type="button"
                            onClick={() => openAllocateModal(room)}
                            className="h-8 rounded-control bg-primary px-3 text-xs font-medium text-on-primary hover:bg-primary-hover"
                          >
                            Allocate
                          </button>
                        ) : null}
                        {data.permissions.canManageBlocks ? (
                          <button
                            type="button"
                            onClick={() => openBlockModal(room)}
                            className="h-8 rounded-control border border-border bg-surface-card px-2.5 text-xs font-medium text-on-error-container hover:bg-error-container"
                          >
                            Block
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* OTA Synchronisation & Conflicts Panel */}
      <section className="overflow-hidden rounded-card border border-border bg-surface-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-on-surface">
              OTA Availability Synchronisation & Inventory Conflicts
            </h2>
            <p className="text-xs text-on-surface-muted">
              Central inventory is authoritative and is never overwritten by unverified OTA responses.
            </p>
          </div>
          {data && data.openConflictsCount > 0 ? (
            <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
              {data.openConflictsCount} Open Conflict(s)
            </span>
          ) : null}
        </div>

        {!data || data.otaSyncLogs.length === 0 ? (
          <div className="p-6 text-center text-xs text-on-surface-muted">
            No OTA synchronisation events recorded yet. Inventory changes automatically trigger availability recalculation.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead className="border-b border-border bg-surface">
                <tr>
                  <th className="px-4 py-2.5 text-xs font-medium text-on-surface-muted">Channel</th>
                  <th className="px-4 py-2.5 text-xs font-medium text-on-surface-muted">Trigger</th>
                  <th className="px-4 py-2.5 text-xs font-medium text-on-surface-muted">Status</th>
                  <th className="px-4 py-2.5 text-xs font-medium text-on-surface-muted">Central vs OTA</th>
                  <th className="px-4 py-2.5 text-xs font-medium text-on-surface-muted">Details</th>
                  <th className="px-4 py-2.5 text-right text-xs font-medium text-on-surface-muted">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-xs">
                {data.otaSyncLogs.slice(0, 12).map((log) => (
                  <tr key={log.id} className="hover:bg-surface">
                    <td className="px-4 py-2.5 font-medium text-on-surface">{log.channelName}</td>
                    <td className="px-4 py-2.5 text-on-surface-muted">{log.triggerEvent}</td>
                    <td className="px-4 py-2.5">
                      <OtaSyncStatusBadge status={log.status} />
                    </td>
                    <td className="px-4 py-2.5 tabular-nums text-on-surface">
                      Central: {log.centralAvailableCount}
                      {log.otaReportedCount !== null ? ` / OTA: ${log.otaReportedCount}` : ""}
                    </td>
                    <td className="px-4 py-2.5 text-on-surface-muted">
                      {log.conflictDetails || "Clean sync"}
                      {log.status === "conflict" &&
                      log.conflictStatus === "open" &&
                      data.permissions.canResyncOta ? (
                        <button
                          type="button"
                          disabled={resyncing}
                          onClick={() => void handleOtaResync(log.id)}
                          className="ml-2 rounded-control bg-primary px-2 py-0.5 text-[11px] font-medium text-on-primary hover:bg-primary-hover"
                        >
                          Resolve &amp; Push Central
                        </button>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5 text-right text-on-surface-muted whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Allocate Room Modal */}
      {allocateRoom ? (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="alloc-modal-title"
        >
          <div className="w-full max-w-lg rounded-card border border-border bg-surface-card shadow-lg">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <h2 id="alloc-modal-title" className="text-base font-semibold text-on-surface">
                Allocate Room {allocateRoom.roomNumber} ({allocateRoom.categoryName})
              </h2>
              <button
                type="button"
                onClick={() => setAllocateRoom(null)}
                className="text-sm text-on-surface-muted hover:text-on-surface"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleAllocateSubmit} className="space-y-4 p-6">
              {allocError ? (
                <div className="rounded-control border border-error/30 bg-error-container px-3 py-2 text-xs text-on-error-container">
                  {allocError}
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-on-surface">
                    Reservation Code <span className="text-error">*</span>
                  </label>
                  <input
                    type="text"
                    value={resCode}
                    onChange={(e) => setResCode(e.target.value)}
                    required
                    className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-on-surface">
                    Guest Name <span className="text-error">*</span>
                  </label>
                  <input
                    type="text"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Full guest name"
                    required
                    className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-on-surface">
                    Booking Source
                  </label>
                  <select
                    value={allocSource}
                    onChange={(e) => setAllocSource(e.target.value as AllocationSource)}
                    className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
                  >
                    {ALLOCATION_SOURCES.map((src) => (
                      <option key={src} value={src}>
                        {src.replace("_", " ").toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-on-surface">
                    Allocation Status
                  </label>
                  <select
                    value={allocStatus}
                    onChange={(e) => setAllocStatus(e.target.value as "confirmed" | "checked_in")}
                    className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
                  >
                    <option value="confirmed">Confirmed (Reserved)</option>
                    <option value="checked_in">Checked-In (Occupied)</option>
                  </select>
                </div>
              </div>

              {allocSource === "ota" ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-on-surface">
                    OTA Channel Name
                  </label>
                  <input
                    type="text"
                    value={channelName}
                    onChange={(e) => setChannelName(e.target.value)}
                    placeholder="e.g. Booking.com, MakeMyTrip, Goibibo"
                    className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
                  />
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-on-surface">
                    Check-In Date <span className="text-error">*</span>
                  </label>
                  <input
                    type="date"
                    value={allocCheckIn}
                    onChange={(e) => setAllocCheckIn(e.target.value)}
                    required
                    className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-on-surface">
                    Check-Out Date <span className="text-error">*</span>
                  </label>
                  <input
                    type="date"
                    value={allocCheckOut}
                    onChange={(e) => setAllocCheckOut(e.target.value)}
                    required
                    className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-on-surface">Notes</label>
                <input
                  type="text"
                  value={allocNotes}
                  onChange={(e) => setAllocNotes(e.target.value)}
                  placeholder="Optional arrival notes..."
                  className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-border pt-4">
                <button
                  type="button"
                  onClick={() => setAllocateRoom(null)}
                  className="h-10 rounded-control border border-border bg-surface-card px-4 text-sm font-medium text-on-surface hover:bg-surface-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={allocSubmitting}
                  className="h-10 rounded-control bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover disabled:opacity-60"
                >
                  {allocSubmitting ? "Allocating..." : "Confirm Allocation"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Block Room Modal */}
      {blockRoom ? (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="avail-block-title"
        >
          <div className="w-full max-w-md rounded-card border border-border bg-surface-card shadow-lg">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <h2 id="avail-block-title" className="text-base font-semibold text-on-surface">
                Block Room {blockRoom.roomNumber}
              </h2>
              <button
                type="button"
                onClick={() => setBlockRoom(null)}
                className="text-sm text-on-surface-muted hover:text-on-surface"
              >
                Close
              </button>
            </div>
            <form onSubmit={handleBlockSubmit} className="space-y-4 p-6">
              {blockError ? (
                <div className="rounded-control border border-error/30 bg-error-container px-3 py-2 text-xs text-on-error-container">
                  {blockError}
                </div>
              ) : null}
              <div>
                <label className="mb-1 block text-xs font-medium text-on-surface">Reason</label>
                <select
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value as RoomBlockReason)}
                  className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
                >
                  {ROOM_BLOCK_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {ROOM_BLOCK_REASON_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-on-surface">Start Date</label>
                  <input
                    type="date"
                    value={blockStart}
                    onChange={(e) => setBlockStart(e.target.value)}
                    required
                    className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-on-surface">End Date</label>
                  <input
                    type="date"
                    value={blockEnd}
                    onChange={(e) => setBlockEnd(e.target.value)}
                    required
                    className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-on-surface">Remarks</label>
                <textarea
                  rows={2}
                  value={blockRemarks}
                  onChange={(e) => setBlockRemarks(e.target.value)}
                  className="w-full rounded-control border border-border bg-surface-card p-3 text-sm text-on-surface"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-border pt-4">
                <button
                  type="button"
                  onClick={() => setBlockRoom(null)}
                  className="h-10 rounded-control border border-border bg-surface-card px-4 text-sm font-medium text-on-surface hover:bg-surface-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={blockSubmitting}
                  className="h-10 rounded-control bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover disabled:opacity-60"
                >
                  {blockSubmitting ? "Blocking..." : "Create Block"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </DashboardShell>
  );
}
