"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import {
  OtaSyncStatusBadge,
  RoomStatusBadge,
  extractApiError,
} from "@/components/rooms/room-badges";
import {
  ROOM_BLOCK_REASONS,
  ROOM_BLOCK_REASON_LABELS,
  ROOM_STATUSES,
  ROOM_STATUS_LABELS,
  getAllowedNextStatuses,
  statusTransitionRequiresReason,
  todayIsoDate,
  type RoomBlockReason,
  type RoomStatus,
} from "@/lib/rooms/rules";

type HotelOption = {
  id: string;
  name: string;
  code: string;
  status: string;
};

type CategoryOption = {
  id: string;
  hotelId: string;
  name: string;
  code: string;
  baseRate: string;
  status: "active" | "inactive";
};

type ActiveBlockSummary = {
  id: string;
  roomId: string;
  reason: RoomBlockReason;
  startDate: string;
  endDate: string;
  remarks: string | null;
  status: "active" | "released" | "expired";
};

type RoomRow = {
  id: string;
  hotelId: string;
  hotelName: string;
  hotelCode: string;
  categoryId: string;
  categoryName: string;
  categoryCode: string;
  categoryBaseRate: string;
  roomNumber: string;
  floor: string;
  location: string | null;
  description: string | null;
  status: RoomStatus;
  isActive: boolean;
  amenitiesSummary: string[];
  activeBlocks: ActiveBlockSummary[];
};

type InventoryPayload = {
  isSuperAdmin: boolean;
  hotels: HotelOption[];
  selectedHotelId: string | null;
  summary: {
    total: number;
    available: number;
    reserved: number;
    occupied: number;
    cleaning: number;
    maintenance: number;
    floors: string[];
  };
  categories: CategoryOption[];
  rooms: RoomRow[];
  permissions: {
    canCreateRoom: boolean;
    canUpdateRoom: boolean;
    canManageBlocks: boolean;
  };
};

type RoomDetailsPayload = {
  room: RoomRow;
  statusHistory: Array<{
    id: string;
    previousStatus: RoomStatus | null;
    newStatus: RoomStatus;
    reason: string | null;
    source: string;
    createdAt: string;
    changedByName: string | null;
    changedByEmail: string | null;
  }>;
  blocks: Array<{
    id: string;
    reason: RoomBlockReason;
    startDate: string;
    endDate: string;
    remarks: string | null;
    status: "active" | "released" | "expired";
    releaseRemarks: string | null;
    releasedAt: string | null;
    createdAt: string;
  }>;
  allocations: Array<{
    id: string;
    reservationCode: string;
    guestName: string;
    source: string;
    channelName: string | null;
    checkInDate: string;
    checkOutDate: string;
    status: string;
  }>;
  otaSyncLogs: Array<{
    id: string;
    channelName: string;
    triggerEvent: string;
    status: "success" | "failed" | "conflict" | "pending";
    centralAvailableCount: number;
    otaReportedCount: number | null;
    conflictDetails: string | null;
    createdAt: string;
  }>;
};

type Props = {
  companyName: string;
  logoUrl: string | null;
  userName?: string | null;
};

export function RoomInventoryClient({ companyName, logoUrl, userName }: Props) {
  const [data, setData] = useState<InventoryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; ok: boolean } | null>(null);

  // Filters
  const [selectedHotelId, setSelectedHotelId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [floorFilter, setFloorFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");

  // Add / Edit Room modal
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<RoomRow | null>(null);
  const [formHotelId, setFormHotelId] = useState("");
  const [formRoomNumber, setFormRoomNumber] = useState("");
  const [formCategoryId, setFormCategoryId] = useState("");
  const [formFloor, setFormFloor] = useState("");
  const [formLocation, setFormLocation] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formStatus, setFormStatus] = useState<RoomStatus>("available");
  const [formCategories, setFormCategories] = useState<CategoryOption[]>([]);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Status change modal
  const [statusModalRoom, setStatusModalRoom] = useState<RoomRow | null>(null);
  const [nextStatus, setNextStatus] = useState<RoomStatus>("available");
  const [statusReason, setStatusReason] = useState("");
  const [statusSubmitting, setStatusSubmitting] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  // Block modal
  const [blockModalRoom, setBlockModalRoom] = useState<RoomRow | null>(null);
  const [blockReason, setBlockReason] = useState<RoomBlockReason>("maintenance");
  const [blockStartDate, setBlockStartDate] = useState(() => todayIsoDate());
  const [blockEndDate, setBlockEndDate] = useState(() => todayIsoDate());
  const [blockRemarks, setBlockRemarks] = useState("");
  const [blockSubmitting, setBlockSubmitting] = useState(false);
  const [blockError, setBlockError] = useState<string | null>(null);

  // Room details drawer
  const [detailsRoomId, setDetailsRoomId] = useState<string | null>(null);
  const [detailsData, setDetailsData] = useState<RoomDetailsPayload | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsTab, setDetailsTab] = useState<"overview" | "history" | "blocks" | "allocations" | "ota">(
    "overview",
  );

  // Release block confirmation dialog
  const [releaseBlockTarget, setReleaseBlockTarget] = useState<{
    id: string;
    startDate: string;
    endDate: string;
    reason: RoomBlockReason;
  } | null>(null);
  const [releaseRemarks, setReleaseRemarks] = useState("");
  const [releasing, setReleasing] = useState(false);

  const showToast = useCallback((message: string, ok = true) => {
    setToast({ message, ok });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3500);
  }, []);

  const fetchInventory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (selectedHotelId) params.set("hotelId", selectedHotelId);
      if (categoryFilter) params.set("categoryId", categoryFilter);
      if (floorFilter) params.set("floor", floorFilter);
      if (statusFilter) params.set("status", statusFilter);
      if (searchQuery.trim()) params.set("q", searchQuery.trim());

      const res = await fetch(`/api/rooms?${params.toString()}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      const body = await res.json();
      if (!res.ok || !body.ok) {
        throw new Error(extractApiError(body, "Failed to load room inventory."));
      }
      setData(body.data as InventoryPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load room inventory.");
    } finally {
      setLoading(false);
    }
  }, [selectedHotelId, categoryFilter, floorFilter, statusFilter, searchQuery]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchInventory();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchInventory]);

  const loadRoomDetails = useCallback(async (roomId: string) => {
    setDetailsRoomId(roomId);
    setDetailsLoading(true);
    setDetailsData(null);
    try {
      const res = await fetch(`/api/rooms/${roomId}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      const body = await res.json();
      if (!res.ok || !body.ok) {
        throw new Error(extractApiError(body, "Failed to load room details."));
      }
      setDetailsData(body.data as RoomDetailsPayload);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load room details.", false);
      setDetailsRoomId(null);
    } finally {
      setDetailsLoading(false);
    }
  }, [showToast]);

  // Load active categories for selected hotel in Add/Edit modal
  useEffect(() => {
    if (!roomModalOpen || !formHotelId) {
      setFormCategories([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/room-categories?hotelId=${encodeURIComponent(formHotelId)}&activeOnly=true`,
          { credentials: "same-origin", cache: "no-store" },
        );
        const body = await res.json();
        if (!cancelled && res.ok && body.ok) {
          const cats = body.data.categories as CategoryOption[];
          setFormCategories(cats);
          setFormCategoryId((prev) =>
            cats.some((c) => c.id === prev) ? prev : (cats[0]?.id ?? ""),
          );
        }
      } catch {
        if (!cancelled) setFormCategories([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [roomModalOpen, formHotelId]);

  function openAddRoomModal() {
    setEditingRoom(null);
    const defaultHotel =
      selectedHotelId || data?.selectedHotelId || data?.hotels[0]?.id || "";
    setFormHotelId(defaultHotel);
    setFormRoomNumber("");
    setFormCategoryId("");
    setFormFloor("");
    setFormLocation("");
    setFormDescription("");
    setFormStatus("available");
    setFormError(null);
    setRoomModalOpen(true);
  }

  function openEditRoomModal(room: RoomRow) {
    setEditingRoom(room);
    setFormHotelId(room.hotelId);
    setFormRoomNumber(room.roomNumber);
    setFormCategoryId(room.categoryId);
    setFormFloor(room.floor);
    setFormLocation(room.location ?? "");
    setFormDescription(room.description ?? "");
    setFormStatus(room.status);
    setFormError(null);
    setRoomModalOpen(true);
  }

  async function handleSaveRoom(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!formHotelId) {
      setFormError("Please select a hotel organisation.");
      return;
    }
    if (!formRoomNumber.trim()) {
      setFormError("Room number is required.");
      return;
    }
    if (!formCategoryId) {
      setFormError("Please select an active room category.");
      return;
    }
    if (!formFloor.trim()) {
      setFormError("Floor is required.");
      return;
    }

    setFormSubmitting(true);
    try {
      const url = editingRoom ? `/api/rooms/${editingRoom.id}` : "/api/rooms";
      const method = editingRoom ? "PATCH" : "POST";
      const payload = editingRoom
        ? {
            roomNumber: formRoomNumber.trim(),
            categoryId: formCategoryId,
            floor: formFloor.trim(),
            location: formLocation.trim() || null,
            description: formDescription.trim() || null,
          }
        : {
            hotelId: formHotelId,
            roomNumber: formRoomNumber.trim(),
            categoryId: formCategoryId,
            floor: formFloor.trim(),
            location: formLocation.trim() || null,
            description: formDescription.trim() || null,
            status: formStatus,
          };

      const res = await fetch(url, {
        method,
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok || !body.ok) {
        throw new Error(extractApiError(body, "Failed to save room."));
      }

      setRoomModalOpen(false);
      showToast(editingRoom ? `Room ${formRoomNumber.trim()} updated.` : `Room ${formRoomNumber.trim()} created.`);
      await fetchInventory();
      if (detailsRoomId && editingRoom?.id === detailsRoomId) {
        await loadRoomDetails(detailsRoomId);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save room.");
    } finally {
      setFormSubmitting(false);
    }
  }

  function openStatusModal(room: RoomRow) {
    const allowed = getAllowedNextStatuses(room.status);
    setStatusModalRoom(room);
    setNextStatus(allowed[0] ?? "available");
    setStatusReason("");
    setStatusError(null);
  }

  async function handleStatusSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!statusModalRoom) return;
    setStatusError(null);

    if (statusTransitionRequiresReason(statusModalRoom.status, nextStatus) && !statusReason.trim()) {
      setStatusError("Please provide a reason for this status transition.");
      return;
    }

    setStatusSubmitting(true);
    try {
      const res = await fetch(`/api/rooms/${statusModalRoom.id}/status`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          reason: statusReason.trim() || null,
        }),
      });
      const body = await res.json();
      if (!res.ok || !body.ok) {
        throw new Error(extractApiError(body, "Failed to update room status."));
      }

      const targetId = statusModalRoom.id;
      const roomNum = statusModalRoom.roomNumber;
      setStatusModalRoom(null);
      showToast(`Room ${roomNum} status updated to ${ROOM_STATUS_LABELS[nextStatus]}.`);
      await fetchInventory();
      if (detailsRoomId === targetId) {
        await loadRoomDetails(targetId);
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : "Failed to update room status.");
    } finally {
      setStatusSubmitting(false);
    }
  }

  function openBlockModal(room: RoomRow) {
    const today = todayIsoDate();
    setBlockModalRoom(room);
    setBlockReason("maintenance");
    setBlockStartDate(today);
    setBlockEndDate(today);
    setBlockRemarks("");
    setBlockError(null);
  }

  async function handleCreateBlock(e: React.FormEvent) {
    e.preventDefault();
    if (!blockModalRoom) return;
    setBlockError(null);

    if (blockEndDate < blockStartDate) {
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
          hotelId: blockModalRoom.hotelId,
          roomId: blockModalRoom.id,
          reason: blockReason,
          startDate: blockStartDate,
          endDate: blockEndDate,
          remarks: blockRemarks.trim() || null,
        }),
      });
      const body = await res.json();
      if (!res.ok || !body.ok) {
        throw new Error(extractApiError(body, "Failed to block room."));
      }

      const targetId = blockModalRoom.id;
      const roomNum = blockModalRoom.roomNumber;
      setBlockModalRoom(null);
      showToast(`Room ${roomNum} blocked (${blockStartDate} to ${blockEndDate}).`);
      await fetchInventory();
      if (detailsRoomId === targetId) {
        await loadRoomDetails(targetId);
      }
    } catch (err) {
      setBlockError(err instanceof Error ? err.message : "Failed to block room.");
    } finally {
      setBlockSubmitting(false);
    }
  }

  async function confirmReleaseBlock() {
    if (!releaseBlockTarget) return;
    setReleasing(true);
    try {
      const res = await fetch(`/api/room-blocks/${releaseBlockTarget.id}/release`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ releaseRemarks: releaseRemarks.trim() || null }),
      });
      const body = await res.json();
      if (!res.ok || !body.ok) {
        throw new Error(extractApiError(body, "Failed to release room block."));
      }
      setReleaseBlockTarget(null);
      setReleaseRemarks("");
      showToast("Room block released and OTA availability recalculated.");
      await fetchInventory();
      if (detailsRoomId) {
        await loadRoomDetails(detailsRoomId);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to release room block.", false);
    } finally {
      setReleasing(false);
    }
  }

  const kpiCards = useMemo(() => {
    const s = data?.summary;
    return [
      { label: "Total Rooms", value: s?.total ?? 0, filter: "", accent: "text-on-surface" },
      { label: "Available", value: s?.available ?? 0, filter: "available", accent: "text-emerald-600" },
      { label: "Reserved", value: s?.reserved ?? 0, filter: "reserved", accent: "text-primary" },
      { label: "Occupied", value: s?.occupied ?? 0, filter: "occupied", accent: "text-blue-600" },
      { label: "Cleaning", value: s?.cleaning ?? 0, filter: "cleaning", accent: "text-amber-600" },
      { label: "Maintenance", value: s?.maintenance ?? 0, filter: "maintenance", accent: "text-rose-600" },
    ];
  }, [data]);

  return (
    <DashboardShell
      activeHref="/dashboard/room-inventory"
      companyName={companyName}
      logoUrl={logoUrl}
      userName={userName}
    >
      {/* Toast banner */}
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
          <h1 className="text-2xl font-semibold tracking-tight text-on-surface">Room Inventory</h1>
          <p className="mt-1 text-sm text-on-surface-muted">
            Manage physical rooms, operational statuses, maintenance blocks, and hotel-scoped inventory.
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
              className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
            >
              <option value="">All Hotel Organisations ({data.hotels.length})</option>
              {data.hotels.map((hotel) => (
                <option key={hotel.id} value={hotel.id}>
                  {hotel.name} ({hotel.code})
                </option>
              ))}
            </select>
          ) : null}

          <a
            href="/dashboard/room-availability"
            className="inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface-card px-4 text-sm font-medium text-on-surface transition-colors hover:bg-surface-muted"
          >
            Room Availability
          </a>

          {data?.permissions.canCreateRoom ? (
            <button
              type="button"
              onClick={openAddRoomModal}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-control bg-primary px-4 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none"
            >
              <span aria-hidden="true">+</span>
              <span>Add Room</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* KPI Summary Cards */}
      <section aria-label="Room Inventory Summary" className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {kpiCards.map((card) => {
          const isSelected = statusFilter === card.filter && card.filter !== "";
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => setStatusFilter(statusFilter === card.filter ? "" : card.filter)}
              className={`flex flex-col items-start rounded-card border bg-surface-card p-4 text-left transition-colors ${
                isSelected
                  ? "border-primary ring-2 ring-primary/15"
                  : "border-border hover:border-primary/40"
              }`}
            >
              <span className="text-xs font-medium text-on-surface-muted">{card.label}</span>
              <span className={`mt-2 text-2xl font-semibold tabular-nums ${card.accent}`}>
                {loading && !data ? "—" : card.value}
              </span>
            </button>
          );
        })}
      </section>

      {/* Filter Toolbar & Table */}
      <section aria-label="Room Inventory List" className="overflow-hidden rounded-card border border-border bg-surface-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search room number..."
              aria-label="Search by room number"
              className="h-10 w-56 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
            />

            <select
              aria-label="Filter by Category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
            >
              <option value="">All Categories</option>
              {(data?.categories ?? []).map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name} ({cat.code})
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by Floor"
              value={floorFilter}
              onChange={(e) => setFloorFilter(e.target.value)}
              className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
            >
              <option value="">All Floors</option>
              {(data?.summary.floors ?? []).map((floor) => (
                <option key={floor} value={floor}>
                  {floor}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
            >
              <option value="">All Statuses</option>
              {ROOM_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {ROOM_STATUS_LABELS[st]}
                </option>
              ))}
            </select>

            {(searchQuery || categoryFilter || floorFilter || statusFilter) ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setCategoryFilter("");
                  setFloorFilter("");
                  setStatusFilter("");
                }}
                className="h-10 rounded-control px-3 text-xs font-medium text-primary hover:bg-primary-container"
              >
                Reset filters
              </button>
            ) : null}
          </div>

          <span className="text-xs text-on-surface-muted tabular-nums">
            Showing {data?.rooms.length ?? 0} room(s)
          </span>
        </div>

        {error ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-on-error-container">{error}</p>
            <button
              type="button"
              onClick={() => void fetchInventory()}
              className="mt-3 inline-flex h-9 items-center rounded-control border border-border bg-surface-card px-4 text-xs font-medium text-on-surface hover:bg-surface-muted"
            >
              Retry
            </button>
          </div>
        ) : loading && !data ? (
          <div className="p-10 text-center text-sm text-on-surface-muted">
            Loading room inventory...
          </div>
        ) : (data?.rooms.length ?? 0) === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-on-surface">No rooms match the current filters.</p>
            <p className="mt-1 text-xs text-on-surface-muted">
              Try adjusting your search criteria or add a new physical room to this hotel.
            </p>
            {data?.permissions.canCreateRoom ? (
              <button
                type="button"
                onClick={openAddRoomModal}
                className="mt-4 inline-flex h-9 items-center rounded-control bg-primary px-4 text-xs font-medium text-on-primary hover:bg-primary-hover"
              >
                + Add Room
              </button>
            ) : null}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead className="border-b border-border bg-surface">
                <tr>
                  <th className="px-4 py-3 text-xs font-medium text-on-surface-muted whitespace-nowrap">Room No.</th>
                  {data?.isSuperAdmin && !selectedHotelId ? (
                    <th className="px-4 py-3 text-xs font-medium text-on-surface-muted whitespace-nowrap">Hotel</th>
                  ) : null}
                  <th className="px-4 py-3 text-xs font-medium text-on-surface-muted whitespace-nowrap">Category</th>
                  <th className="px-4 py-3 text-xs font-medium text-on-surface-muted whitespace-nowrap">Floor</th>
                  <th className="px-4 py-3 text-xs font-medium text-on-surface-muted whitespace-nowrap">Location</th>
                  <th className="px-4 py-3 text-xs font-medium text-on-surface-muted whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 text-xs font-medium text-on-surface-muted whitespace-nowrap">Active Blocks</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-on-surface-muted whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data?.rooms.map((room) => (
                  <tr key={room.id} className="hover:bg-surface">
                    <td className="px-4 py-3 text-sm font-semibold text-primary tabular-nums whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void loadRoomDetails(room.id)}
                        className="hover:underline"
                      >
                        {room.roomNumber}
                      </button>
                    </td>
                    {data.isSuperAdmin && !selectedHotelId ? (
                      <td className="px-4 py-3 text-sm text-on-surface-muted whitespace-nowrap">
                        {room.hotelName}
                      </td>
                    ) : null}
                    <td className="px-4 py-3 text-sm text-on-surface whitespace-nowrap">
                      <div>{room.categoryName}</div>
                      <div className="text-xs text-on-surface-muted">{room.categoryCode}</div>
                    </td>
                    <td className="px-4 py-3 text-sm text-on-surface-muted whitespace-nowrap">
                      {room.floor}
                    </td>
                    <td className="px-4 py-3 text-sm text-on-surface-muted">
                      {room.location || "—"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <RoomStatusBadge status={room.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-on-surface-muted whitespace-nowrap">
                      {room.activeBlocks.length > 0 ? (
                        <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 font-medium text-rose-800">
                          {room.activeBlocks.length} active ({room.activeBlocks[0].startDate})
                        </span>
                      ) : (
                        <span>None</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => void loadRoomDetails(room.id)}
                          className="h-8 rounded-control border border-border bg-surface-card px-2.5 text-xs font-medium text-on-surface hover:bg-surface-muted"
                        >
                          Details
                        </button>
                        {data.permissions.canUpdateRoom ? (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditRoomModal(room)}
                              className="h-8 rounded-control border border-border bg-surface-card px-2.5 text-xs font-medium text-on-surface hover:bg-surface-muted"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => openStatusModal(room)}
                              className="h-8 rounded-control border border-primary/30 bg-primary-container px-2.5 text-xs font-medium text-primary hover:bg-primary hover:text-on-primary"
                            >
                              Status
                            </button>
                          </>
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

      {/* Add / Edit Room Modal */}
      {roomModalOpen ? (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="room-modal-title"
        >
          <div className="w-full max-w-lg rounded-card border border-border bg-surface-card shadow-lg">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <h2 id="room-modal-title" className="text-base font-semibold text-on-surface">
                {editingRoom ? `Edit Room ${editingRoom.roomNumber}` : "Add New Room"}
              </h2>
              <button
                type="button"
                onClick={() => setRoomModalOpen(false)}
                className="text-sm text-on-surface-muted hover:text-on-surface"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSaveRoom} className="space-y-4 p-6">
              {formError ? (
                <div className="rounded-control border border-error/30 bg-error-container px-3 py-2 text-xs text-on-error-container">
                  {formError}
                </div>
              ) : null}

              <div>
                <label className="mb-1 block text-xs font-medium text-on-surface">
                  Hotel Organisation <span className="text-error">*</span>
                </label>
                <select
                  value={formHotelId}
                  disabled={Boolean(editingRoom)}
                  onChange={(e) => setFormHotelId(e.target.value)}
                  required
                  className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface disabled:bg-surface-muted"
                >
                  <option value="">Select hotel...</option>
                  {(data?.hotels ?? []).map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-on-surface">
                    Room Number <span className="text-error">*</span>
                  </label>
                  <input
                    type="text"
                    value={formRoomNumber}
                    onChange={(e) => setFormRoomNumber(e.target.value)}
                    placeholder="e.g. 105 or A-201"
                    required
                    className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-on-surface">
                    Floor <span className="text-error">*</span>
                  </label>
                  <input
                    type="text"
                    value={formFloor}
                    onChange={(e) => setFormFloor(e.target.value)}
                    placeholder="e.g. 1st Floor"
                    required
                    className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-on-surface">
                    Room Category <span className="text-error">*</span>
                  </label>
                  <select
                    value={formCategoryId}
                    onChange={(e) => setFormCategoryId(e.target.value)}
                    required
                    className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
                  >
                    <option value="">Select active category...</option>
                    {formCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name} ({cat.code})
                      </option>
                    ))}
                  </select>
                </div>

                {!editingRoom ? (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-on-surface">
                      Initial Operational Status <span className="text-error">*</span>
                    </label>
                    <select
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value as RoomStatus)}
                      className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
                    >
                      {ROOM_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {ROOM_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-on-surface">
                  Location / Wing / View
                </label>
                <input
                  type="text"
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  placeholder="e.g. East Wing • Courtyard View"
                  className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-on-surface">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Room specifications, layout notes, accessibility details..."
                  className="w-full rounded-control border border-border bg-surface-card p-3 text-sm text-on-surface"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-border pt-4">
                <button
                  type="button"
                  onClick={() => setRoomModalOpen(false)}
                  className="h-10 rounded-control border border-border bg-surface-card px-4 text-sm font-medium text-on-surface hover:bg-surface-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="h-10 rounded-control bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover disabled:opacity-60"
                >
                  {formSubmitting ? "Saving..." : editingRoom ? "Save Changes" : "Create Room"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Change Room Status Modal */}
      {statusModalRoom ? (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="status-modal-title"
        >
          <div className="w-full max-w-md rounded-card border border-border bg-surface-card shadow-lg">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <h2 id="status-modal-title" className="text-base font-semibold text-on-surface">
                Change Status — Room {statusModalRoom.roomNumber}
              </h2>
              <button
                type="button"
                onClick={() => setStatusModalRoom(null)}
                className="text-sm text-on-surface-muted hover:text-on-surface"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleStatusSubmit} className="space-y-4 p-6">
              {statusError ? (
                <div className="rounded-control border border-error/30 bg-error-container px-3 py-2 text-xs text-on-error-container">
                  {statusError}
                </div>
              ) : null}

              <div className="flex items-center justify-between rounded-control bg-surface px-3 py-2 text-xs">
                <span className="text-on-surface-muted">Current Status</span>
                <RoomStatusBadge status={statusModalRoom.status} />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-on-surface">
                  New Operational Status <span className="text-error">*</span>
                </label>
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as RoomStatus)}
                  className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
                >
                  {getAllowedNextStatuses(statusModalRoom.status).map((st) => (
                    <option key={st} value={st}>
                      {ROOM_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-on-surface-muted">
                  Only approved SOW status transitions are permitted.
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-on-surface">
                  Reason{" "}
                  {statusTransitionRequiresReason(statusModalRoom.status, nextStatus) ? (
                    <span className="text-error">*</span>
                  ) : (
                    <span className="text-on-surface-muted">(optional)</span>
                  )}
                </label>
                <textarea
                  rows={3}
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                  placeholder="Enter reason for status change..."
                  className="w-full rounded-control border border-border bg-surface-card p-3 text-sm text-on-surface"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-border pt-4">
                <button
                  type="button"
                  onClick={() => setStatusModalRoom(null)}
                  className="h-10 rounded-control border border-border bg-surface-card px-4 text-sm font-medium text-on-surface hover:bg-surface-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={statusSubmitting}
                  className="h-10 rounded-control bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover disabled:opacity-60"
                >
                  {statusSubmitting ? "Updating..." : "Confirm Status Change"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Create Maintenance / Operational Block Modal */}
      {blockModalRoom ? (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="block-modal-title"
        >
          <div className="w-full max-w-md rounded-card border border-border bg-surface-card shadow-lg">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <h2 id="block-modal-title" className="text-base font-semibold text-on-surface">
                Block Room {blockModalRoom.roomNumber}
              </h2>
              <button
                type="button"
                onClick={() => setBlockModalRoom(null)}
                className="text-sm text-on-surface-muted hover:text-on-surface"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleCreateBlock} className="space-y-4 p-6">
              {blockError ? (
                <div className="rounded-control border border-error/30 bg-error-container px-3 py-2 text-xs text-on-error-container">
                  {blockError}
                </div>
              ) : null}

              <div>
                <label className="mb-1 block text-xs font-medium text-on-surface">
                  Blocking Reason <span className="text-error">*</span>
                </label>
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
                  <label className="mb-1 block text-xs font-medium text-on-surface">
                    Start Date <span className="text-error">*</span>
                  </label>
                  <input
                    type="date"
                    value={blockStartDate}
                    onChange={(e) => setBlockStartDate(e.target.value)}
                    required
                    className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-on-surface">
                    End Date <span className="text-error">*</span>
                  </label>
                  <input
                    type="date"
                    value={blockEndDate}
                    onChange={(e) => setBlockEndDate(e.target.value)}
                    required
                    className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-on-surface">Remarks</label>
                <textarea
                  rows={3}
                  value={blockRemarks}
                  onChange={(e) => setBlockRemarks(e.target.value)}
                  placeholder="Work order reference, technician notes..."
                  className="w-full rounded-control border border-border bg-surface-card p-3 text-sm text-on-surface"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-border pt-4">
                <button
                  type="button"
                  onClick={() => setBlockModalRoom(null)}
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

      {/* Room Details Drawer */}
      {detailsRoomId ? (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-black/40"
          role="dialog"
          aria-modal="true"
          aria-label="Room Details"
        >
          <div className="flex h-full w-full max-w-2xl flex-col bg-surface-card shadow-xl">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-on-surface">
                  {detailsData ? `Room ${detailsData.room.roomNumber}` : "Room Details"}
                </h2>
                {detailsData ? (
                  <p className="text-xs text-on-surface-muted">
                    {detailsData.room.hotelName} • {detailsData.room.categoryName} •{" "}
                    {detailsData.room.floor}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setDetailsRoomId(null)}
                className="rounded-control border border-border px-3 py-1.5 text-xs font-medium text-on-surface hover:bg-surface-muted"
              >
                Close
              </button>
            </div>

            {detailsLoading || !detailsData ? (
              <div className="p-8 text-center text-sm text-on-surface-muted">
                Loading room details...
              </div>
            ) : (
              <>
                <div className="flex gap-1 border-b border-border px-6 pt-3">
                  {(
                    [
                      ["overview", "Overview"],
                      ["history", `Status History (${detailsData.statusHistory.length})`],
                      ["blocks", `Blocks (${detailsData.blocks.length})`],
                      ["allocations", `Allocations (${detailsData.allocations.length})`],
                      ["ota", `OTA Sync (${detailsData.otaSyncLogs.length})`],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setDetailsTab(key)}
                      className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                        detailsTab === key
                          ? "border-primary text-primary"
                          : "border-transparent text-on-surface-muted hover:text-on-surface"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex-1 overflow-y-auto p-6">
                  {detailsTab === "overview" ? (
                    <div className="space-y-4 text-sm">
                      <div className="grid grid-cols-2 gap-4 rounded-card border border-border bg-surface p-4">
                        <div>
                          <div className="text-xs text-on-surface-muted">Operational Status</div>
                          <div className="mt-1">
                            <RoomStatusBadge status={detailsData.room.status} />
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-on-surface-muted">Category & Base Rate</div>
                          <div className="mt-1 font-medium text-on-surface">
                            {detailsData.room.categoryName} (₹{detailsData.room.categoryBaseRate})
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-on-surface-muted">Floor</div>
                          <div className="mt-1 font-medium text-on-surface">{detailsData.room.floor}</div>
                        </div>
                        <div>
                          <div className="text-xs text-on-surface-muted">Location</div>
                          <div className="mt-1 font-medium text-on-surface">
                            {detailsData.room.location || "—"}
                          </div>
                        </div>
                      </div>

                      <div>
                        <div className="text-xs font-medium text-on-surface-muted">Description</div>
                        <p className="mt-1 text-sm text-on-surface">
                          {detailsData.room.description || "No description provided."}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2 pt-2">
                        {data?.permissions.canUpdateRoom ? (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditRoomModal(detailsData.room)}
                              className="h-9 rounded-control border border-border bg-surface-card px-3 text-xs font-medium text-on-surface hover:bg-surface-muted"
                            >
                              Edit Room
                            </button>
                            <button
                              type="button"
                              onClick={() => openStatusModal(detailsData.room)}
                              className="h-9 rounded-control bg-primary px-3 text-xs font-medium text-on-primary hover:bg-primary-hover"
                            >
                              Change Status
                            </button>
                          </>
                        ) : null}
                        {data?.permissions.canManageBlocks ? (
                          <button
                            type="button"
                            onClick={() => openBlockModal(detailsData.room)}
                            className="h-9 rounded-control border border-border bg-surface-card px-3 text-xs font-medium text-on-error-container hover:bg-error-container"
                          >
                            Add Maintenance Block
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ) : null}

                  {detailsTab === "history" ? (
                    detailsData.statusHistory.length === 0 ? (
                      <p className="text-sm text-on-surface-muted">No status changes recorded yet.</p>
                    ) : (
                      <ul className="space-y-3">
                        {detailsData.statusHistory.map((item) => (
                          <li
                            key={item.id}
                            className="rounded-control border border-border bg-surface p-3 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                {item.previousStatus ? (
                                  <>
                                    <RoomStatusBadge status={item.previousStatus} />
                                    <span className="text-on-surface-muted">→</span>
                                  </>
                                ) : null}
                                <RoomStatusBadge status={item.newStatus} />
                              </div>
                              <span className="text-on-surface-muted">
                                {new Date(item.createdAt).toLocaleString()}
                              </span>
                            </div>
                            <div className="mt-2 text-on-surface-muted">
                              Changed by:{" "}
                              <span className="font-medium text-on-surface">
                                {item.changedByName || item.changedByEmail || "System"}
                              </span>
                              {item.reason ? ` • Reason: ${item.reason}` : ""}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )
                  ) : null}

                  {detailsTab === "blocks" ? (
                    detailsData.blocks.length === 0 ? (
                      <p className="text-sm text-on-surface-muted">No blocks recorded for this room.</p>
                    ) : (
                      <ul className="space-y-3">
                        {detailsData.blocks.map((block) => (
                          <li
                            key={block.id}
                            className="rounded-control border border-border bg-surface p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-on-surface">
                                {ROOM_BLOCK_REASON_LABELS[block.reason]} ({block.startDate} to{" "}
                                {block.endDate})
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 font-medium ${
                                  block.status === "active"
                                    ? "bg-rose-50 text-rose-800"
                                    : "bg-surface-muted text-on-surface-muted"
                                }`}
                              >
                                {block.status}
                              </span>
                            </div>
                            {block.remarks ? (
                              <p className="mt-1 text-on-surface-muted">{block.remarks}</p>
                            ) : null}
                            {block.releaseRemarks ? (
                              <p className="mt-1 text-on-surface-muted">
                                Release note: {block.releaseRemarks}
                              </p>
                            ) : null}
                            {block.status === "active" && data?.permissions.canManageBlocks ? (
                              <div className="mt-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReleaseBlockTarget({
                                      id: block.id,
                                      startDate: block.startDate,
                                      endDate: block.endDate,
                                      reason: block.reason,
                                    })
                                  }
                                  className="h-7 rounded-control border border-border bg-surface-card px-2.5 text-xs font-medium text-on-surface hover:bg-surface-muted"
                                >
                                  Release Block
                                </button>
                              </div>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    )
                  ) : null}

                  {detailsTab === "allocations" ? (
                    detailsData.allocations.length === 0 ? (
                      <p className="text-sm text-on-surface-muted">No reservation allocations for this room.</p>
                    ) : (
                      <ul className="space-y-3">
                        {detailsData.allocations.map((alloc) => (
                          <li
                            key={alloc.id}
                            className="rounded-control border border-border bg-surface p-3 text-xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-on-surface">
                                {alloc.reservationCode} — {alloc.guestName}
                              </span>
                              <span className="rounded-full bg-primary-container px-2 py-0.5 font-medium text-primary">
                                {alloc.status}
                              </span>
                            </div>
                            <div className="mt-1 text-on-surface-muted">
                              {alloc.checkInDate} to {alloc.checkOutDate} • Source: {alloc.source}
                              {alloc.channelName ? ` (${alloc.channelName})` : ""}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )
                  ) : null}

                  {detailsTab === "ota" ? (
                    detailsData.otaSyncLogs.length === 0 ? (
                      <p className="text-sm text-on-surface-muted">No OTA sync events recorded yet.</p>
                    ) : (
                      <ul className="space-y-3">
                        {detailsData.otaSyncLogs.map((log) => (
                          <li
                            key={log.id}
                            className="rounded-control border border-border bg-surface p-3 text-xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-on-surface">{log.channelName}</span>
                              <OtaSyncStatusBadge status={log.status} />
                            </div>
                            <div className="mt-1 text-on-surface-muted">
                              Trigger: {log.triggerEvent} • Central Available:{" "}
                              {log.centralAvailableCount}
                              {log.otaReportedCount !== null
                                ? ` • OTA Reported: ${log.otaReportedCount}`
                                : ""}
                            </div>
                            {log.conflictDetails ? (
                              <p className="mt-1 text-amber-800">{log.conflictDetails}</p>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    )
                  ) : null}
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}

      {/* Release Block Confirmation Dialog */}
      {releaseBlockTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="release-block-title"
        >
          <div className="w-full max-w-md rounded-card border border-border bg-surface-card p-6 shadow-xl">
            <h3 id="release-block-title" className="text-base font-semibold text-on-surface">
              Release Room Block?
            </h3>
            <p className="mt-1 text-xs text-on-surface-muted">
              Releasing the {ROOM_BLOCK_REASON_LABELS[releaseBlockTarget.reason]} block (
              {releaseBlockTarget.startDate} to {releaseBlockTarget.endDate}) will restore room
              availability and trigger OTA synchronisation.
            </p>
            <div className="mt-4">
              <label className="mb-1 block text-xs font-medium text-on-surface">
                Release Remarks (optional)
              </label>
              <input
                type="text"
                value={releaseRemarks}
                onChange={(e) => setReleaseRemarks(e.target.value)}
                placeholder="e.g. AC repair completed and verified"
                className="h-10 w-full rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReleaseBlockTarget(null)}
                className="h-9 rounded-control border border-border bg-surface-card px-4 text-xs font-medium text-on-surface hover:bg-surface-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={releasing}
                onClick={() => void confirmReleaseBlock()}
                className="h-9 rounded-control bg-primary px-4 text-xs font-medium text-on-primary hover:bg-primary-hover disabled:opacity-60"
              >
                {releasing ? "Releasing..." : "Confirm Release"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </DashboardShell>
  );
}
