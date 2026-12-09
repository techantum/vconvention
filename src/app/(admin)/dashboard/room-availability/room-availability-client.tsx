"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AdminSidebar } from "@/components/dashboard/admin-sidebar";
import { Select } from "@/components/ui/select";
import {
  ALLOCATION_SOURCES,
  ROOM_BLOCK_REASONS,
  ROOM_BLOCK_REASON_LABELS,
  ROOM_STATUS_LABELS,
  addDaysIso,
  type AllocationSource,
  type RoomAvailabilityState,
  type RoomBlockReason,
  type RoomStatus,
} from "@/lib/rooms/rules";

export type AvailabilityHotelOption = {
  id: string;
  name: string;
  code: string;
  status: string;
};

export type AvailabilityCategoryOption = {
  id: string;
  hotelId: string;
  name: string;
  code: string;
  baseRate: string;
  status: string;
};

export type CategoryBreakdownItem = {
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

export type OverlappingBlockItem = {
  id: string;
  hotelId: string;
  roomId: string;
  reason: RoomBlockReason;
  startDate: string;
  endDate: string;
  remarks: string | null;
  status: "active" | "released" | "expired";
};

export type OverlappingAllocationItem = {
  id: string;
  hotelId: string;
  roomId: string;
  reservationCode: string;
  guestName: string;
  source: AllocationSource;
  channelName: string | null;
  checkInDate: string;
  checkOutDate: string;
  status: string;
};

export type AvailabilityRoomTile = {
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
  availabilityState: RoomAvailabilityState;
  assignedManagerName?: string | null;
  overlappingBlocks: OverlappingBlockItem[];
  overlappingAllocations: OverlappingAllocationItem[];
};

export type OtaSyncLogItem = {
  id: string;
  hotelId: string;
  channelName: string;
  triggerEvent: string;
  status: "success" | "failed" | "conflict";
  affectedCategoryId: string | null;
  affectedRoomId: string | null;
  centralAvailableCount: number;
  otaReportedCount: number | null;
  conflictDetails: string | null;
  conflictStatus: "open" | "resolved" | "ignored" | null;
  createdAt: string;
};

export type RoomAvailabilityPayload = {
  isSuperAdmin: boolean;
  hotels: AvailabilityHotelOption[];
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
  categories: AvailabilityCategoryOption[];
  categoryBreakdown: CategoryBreakdownItem[];
  rooms: AvailabilityRoomTile[];
  otaSyncLogs: OtaSyncLogItem[];
  openConflictsCount: number;
  permissions: {
    canAllocate: boolean;
    canManageBlocks: boolean;
    canUpdateStatus?: boolean;
    canResyncOta: boolean;
  };
};

type RoomDetailsResponse = {
  room: {
    id: string;
    hotelId: string;
    hotelName: string;
    roomNumber: string;
    categoryName: string;
    floor: string;
    location: string | null;
    description: string | null;
    status: RoomStatus;
  };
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
    source: AllocationSource;
    channelName: string | null;
    checkInDate: string;
    checkOutDate: string;
    status: string;
    notes: string | null;
  }>;
};

type RoomAvailabilityClientProps = {
  initialData: RoomAvailabilityPayload | null;
  initialError: string | null;
  defaultStartDate: string;
  defaultEndDate: string;
  companyName: string;
  logoUrl: string | null;
  userName?: string | null;
};

const AVAILABILITY_STATE_LABELS: Record<RoomAvailabilityState, string> = {
  available: "Available",
  occupied: "Occupied",
  reserved: "Reserved",
  blocked: "Blocked",
  cleaning: "Cleaning",
  maintenance: "Maintenance",
};

const SOURCE_LABELS: Record<AllocationSource, string> = {
  walk_in: "Walk-In",
  direct: "Direct",
  ota: "OTA",
  corporate: "Corporate",
  group: "Group",
};

function formatShortManagerName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? fullName;
  const lastInitial = parts[parts.length - 1]?.[0]?.toUpperCase();
  return lastInitial ? `${parts[0]} ${lastInitial}.` : parts[0];
}

function getAvailabilityBadgeClass(state: RoomAvailabilityState): string {
  switch (state) {
    case "available":
      return "bg-success-container text-on-success-container";
    case "occupied":
      return "bg-info-container text-on-info-container";
    case "reserved":
      return "bg-primary-container text-on-primary-container";
    case "cleaning":
      return "bg-warning-container text-on-warning-container";
    case "blocked":
    case "maintenance":
      return "bg-error-container text-on-error-container";
  }
}

function getSourceBadgeClass(source: AllocationSource): string {
  if (source === "ota") {
    return "bg-primary-container text-on-primary-container";
  }
  if (source === "walk_in") {
    return "bg-info-container text-on-info-container";
  }
  return "bg-surface-muted text-on-surface-muted";
}

function formatDisplayDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatDateTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function parseApiError(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as {
      error?: { message?: string; details?: Array<{ message?: string }> };
    };
    const detailMsg = body?.error?.details?.[0]?.message;
    return detailMsg || body?.error?.message || fallback;
  } catch {
    return fallback;
  }
}

export function RoomAvailabilityClient({
  initialData,
  initialError,
  defaultStartDate,
  defaultEndDate,
  companyName,
  logoUrl,
  userName,
}: RoomAvailabilityClientProps) {
  const router = useRouter();
  const actorName = userName?.trim() || "Super Admin";
  const initials =
    actorName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "SA";

  // Shell UI state
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  // Live availability state
  const [data, setData] = useState<RoomAvailabilityPayload | null>(initialData);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(initialError);

  // Filters & controls
  const [selectedHotelId, setSelectedHotelId] = useState<string>(
    initialData?.selectedHotelId ?? "",
  );
  const [startDate, setStartDate] = useState<string>(initialData?.startDate ?? defaultStartDate);
  const endDate = startDate ? addDaysIso(startDate, 1) : defaultEndDate;
  const [stateFilter, setStateFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [floorFilter, setFloorFilter] = useState<string>("all");

  // Toast
  const [toast, setToast] = useState<{ message: string; isError?: boolean } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Quick Allocate modal
  const [allocateRoom, setAllocateRoom] = useState<AvailabilityRoomTile | null>(null);
  const [allocCode, setAllocCode] = useState("");
  const [allocGuestName, setAllocGuestName] = useState("");
  const [allocSource, setAllocSource] = useState<AllocationSource>("walk_in");
  const [allocChannel, setAllocChannel] = useState("");
  const [allocStatus, setAllocStatus] = useState<"confirmed" | "checked_in">("confirmed");
  const [allocCheckIn, setAllocCheckIn] = useState(defaultStartDate);
  const [allocCheckOut, setAllocCheckOut] = useState(defaultEndDate);
  const [allocNotes, setAllocNotes] = useState("");
  const [allocSubmitting, setAllocSubmitting] = useState(false);
  const [allocError, setAllocError] = useState<string | null>(null);

  // Block Room modal
  const [blockRoom, setBlockRoom] = useState<AvailabilityRoomTile | null>(null);
  const [blockReason, setBlockReason] = useState<RoomBlockReason>("maintenance");
  const [blockStart, setBlockStart] = useState(defaultStartDate);
  const [blockEnd, setBlockEnd] = useState(defaultEndDate);
  const [blockRemarks, setBlockRemarks] = useState("");
  const [blockSubmitting, setBlockSubmitting] = useState(false);
  const [blockError, setBlockError] = useState<string | null>(null);

  // Release Block confirmation modal
  const [releaseTarget, setReleaseTarget] = useState<{
    roomNumber: string;
    block: OverlappingBlockItem;
  } | null>(null);
  const [releaseRemarks, setReleaseRemarks] = useState("");
  const [releaseSubmitting, setReleaseSubmitting] = useState(false);

  // Status update confirmation modal (Mark Ready / Mark Available)
  const [statusConfirmTarget, setStatusConfirmTarget] = useState<{
    room: AvailabilityRoomTile;
    targetStatus: RoomStatus;
    title: string;
    description: string;
  } | null>(null);
  const [statusSubmitting, setStatusSubmitting] = useState(false);

  // Room Details drawer/modal (GET /api/rooms/[roomId])
  const [detailsRoomId, setDetailsRoomId] = useState<string | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [detailsData, setDetailsData] = useState<RoomDetailsResponse | null>(null);

  // OTA Sync state
  const [resyncing, setResyncing] = useState(false);
  const [conflictBusyId, setConflictBusyId] = useState<string | null>(null);
  const autoSyncInFlightRef = useRef(false);

  const showToast = useCallback((message: string, isError = false) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, isError });
    toastTimerRef.current = setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as Node | null;
      if (notifRef.current && target && !notifRef.current.contains(target)) setNotifOpen(false);
      if (profileRef.current && target && !profileRef.current.contains(target))
        setProfileOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setNotifOpen(false);
        setProfileOpen(false);
        setMobileSidebarOpen(false);
        setAllocateRoom(null);
        setBlockRoom(null);
        setReleaseTarget(null);
        setStatusConfirmTarget(null);
        setDetailsRoomId(null);
      }
    }
    document.addEventListener("click", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("click", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const fetchAvailability = useCallback(
    async (overrides?: {
      hotelId?: string;
      startDate?: string;
      endDate?: string;
      categoryId?: string;
      floor?: string;
    }) => {
      const nextHotelId = overrides?.hotelId !== undefined ? overrides.hotelId : selectedHotelId;
      const nextStart = overrides?.startDate !== undefined ? overrides.startDate : startDate;
      const nextEnd = overrides?.endDate !== undefined ? overrides.endDate : endDate;
      const nextCat = overrides?.categoryId !== undefined ? overrides.categoryId : categoryFilter;
      const nextFloor = overrides?.floor !== undefined ? overrides.floor : floorFilter;

      if (!nextStart || !nextEnd || nextEnd <= nextStart) {
        return;
      }

      setLoading(true);
      setLoadError(null);
      try {
        const params = new URLSearchParams({
          startDate: nextStart,
          endDate: nextEnd,
        });
        if (nextHotelId) params.set("hotelId", nextHotelId);
        if (nextCat && nextCat !== "all") params.set("categoryId", nextCat);
        if (nextFloor && nextFloor !== "all") params.set("floor", nextFloor);

        const res = await fetch(`/api/room-availability?${params.toString()}`, {
          credentials: "same-origin",
        });
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        if (!res.ok) {
          const msg = await parseApiError(res, "Failed to load room availability.");
          setLoadError(msg);
          return;
        }
        const body = (await res.json()) as { ok?: boolean; data?: RoomAvailabilityPayload };
        if (body.ok && body.data) {
          setData(body.data);
        }
      } catch {
        setLoadError("Network error while loading room availability.");
      } finally {
        setLoading(false);
      }
    },
    [selectedHotelId, startDate, endDate, categoryFilter, floorFilter, router],
  );

  // Filter change helpers (trigger live availability fetch without synchronous effect setState)
  function handleHotelChange(nextHotelId: string) {
    setSelectedHotelId(nextHotelId);
    setCategoryFilter("all");
    setFloorFilter("all");
    void fetchAvailability({
      hotelId: nextHotelId,
      categoryId: "all",
      floor: "all",
    });
  }

  function handleDateChange(nextDate: string) {
    setStartDate(nextDate);
    if (nextDate) {
      void fetchAvailability({
        startDate: nextDate,
        endDate: addDaysIso(nextDate, 1),
      });
    }
  }

  function handleCategoryChange(nextCategory: string) {
    setCategoryFilter(nextCategory);
    void fetchAvailability({ categoryId: nextCategory });
  }

  function handleFloorChange(nextFloor: string) {
    setFloorFilter(nextFloor);
    void fetchAvailability({ floor: nextFloor });
  }

  const openDetailsModal = useCallback(
    async (roomId: string) => {
      setDetailsRoomId(roomId);
      setDetailsLoading(true);
      setDetailsError(null);
      setDetailsData(null);
      try {
        const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}`, {
          credentials: "same-origin",
        });
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        if (!res.ok) {
          setDetailsError(await parseApiError(res, "Unable to load room details."));
          return;
        }
        const body = (await res.json()) as { ok?: boolean; data?: RoomDetailsResponse };
        if (body.ok && body.data) {
          setDetailsData(body.data);
        }
      } catch {
        setDetailsError("Network error while loading room details.");
      } finally {
        setDetailsLoading(false);
      }
    },
    [router],
  );

  function openAllocateModal(room: AvailabilityRoomTile) {
    setAllocateRoom(room);
    setAllocCode(`VC-${Math.floor(10000 + Math.random() * 90000)}`);
    setAllocGuestName("");
    setAllocSource("walk_in");
    setAllocChannel("");
    setAllocStatus("confirmed");
    setAllocCheckIn(startDate);
    setAllocCheckOut(endDate);
    setAllocNotes("");
    setAllocError(null);
  }

  function openBlockModal(room: AvailabilityRoomTile) {
    setBlockRoom(room);
    setBlockReason("maintenance");
    setBlockStart(startDate);
    setBlockEnd(endDate);
    setBlockRemarks("");
    setBlockError(null);
  }

  async function handleAllocateSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!allocateRoom || allocSubmitting) return;

    if (allocCheckOut <= allocCheckIn) {
      setAllocError("Check-out date must be after check-in date.");
      return;
    }
    if (allocGuestName.trim().length < 2) {
      setAllocError("Guest name is required (at least 2 characters).");
      return;
    }
    if (allocCode.trim().length < 3) {
      setAllocError("Reservation code must be at least 3 characters.");
      return;
    }

    setAllocSubmitting(true);
    setAllocError(null);
    try {
      const res = await fetch("/api/room-allocations", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId: allocateRoom.hotelId,
          roomId: allocateRoom.id,
          reservationCode: allocCode.trim(),
          guestName: allocGuestName.trim(),
          source: allocSource,
          channelName: allocSource === "ota" ? allocChannel.trim() || "OTA Channel" : null,
          checkInDate: allocCheckIn,
          checkOutDate: allocCheckOut,
          status: allocStatus,
          notes: allocNotes.trim() || null,
        }),
      });
      if (!res.ok) {
        setAllocError(await parseApiError(res, "Failed to allocate room."));
        return;
      }
      setAllocateRoom(null);
      showToast(`Room ${allocateRoom.roomNumber} allocated to ${allocGuestName.trim()}.`);
      await fetchAvailability();
    } catch {
      setAllocError("Network error while creating room allocation.");
    } finally {
      setAllocSubmitting(false);
    }
  }

  async function handleBlockSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!blockRoom || blockSubmitting) return;

    if (blockEnd < blockStart) {
      setBlockError("End date must be on or after start date.");
      return;
    }

    setBlockSubmitting(true);
    setBlockError(null);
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
      if (!res.ok) {
        setBlockError(await parseApiError(res, "Failed to block room."));
        return;
      }
      setBlockRoom(null);
      showToast(
        `Room ${blockRoom.roomNumber} blocked (${ROOM_BLOCK_REASON_LABELS[blockReason]}).`,
      );
      await fetchAvailability();
    } catch {
      setBlockError("Network error while blocking room.");
    } finally {
      setBlockSubmitting(false);
    }
  }

  async function handleConfirmReleaseBlock() {
    if (!releaseTarget || releaseSubmitting) return;
    setReleaseSubmitting(true);
    try {
      const res = await fetch(
        `/api/room-blocks/${encodeURIComponent(releaseTarget.block.id)}/release`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            releaseRemarks: releaseRemarks.trim() || null,
          }),
        },
      );
      if (!res.ok) {
        showToast(await parseApiError(res, "Failed to release room block."), true);
        return;
      }
      const roomNum = releaseTarget.roomNumber;
      const openDetailsId = detailsRoomId;
      setReleaseTarget(null);
      setReleaseRemarks("");
      showToast(`Block released for Room ${roomNum}.`);
      await fetchAvailability();
      if (openDetailsId) {
        await openDetailsModal(openDetailsId);
      }
    } catch {
      showToast("Network error while releasing room block.", true);
    } finally {
      setReleaseSubmitting(false);
    }
  }

  async function handleConfirmStatusChange() {
    if (!statusConfirmTarget || statusSubmitting) return;
    setStatusSubmitting(true);
    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(statusConfirmTarget.room.id)}/status`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: statusConfirmTarget.targetStatus,
            reason: `Marked ${ROOM_STATUS_LABELS[statusConfirmTarget.targetStatus]} from Room Availability board`,
          }),
        },
      );
      if (!res.ok) {
        showToast(await parseApiError(res, "Failed to update room status."), true);
        return;
      }
      const roomNum = statusConfirmTarget.room.roomNumber;
      const targetLabel = ROOM_STATUS_LABELS[statusConfirmTarget.targetStatus];
      setStatusConfirmTarget(null);
      showToast(`Room ${roomNum} marked ${targetLabel}.`);
      await fetchAvailability();
    } catch {
      showToast("Network error while updating room status.", true);
    } finally {
      setStatusSubmitting(false);
    }
  }

  async function handleResyncOta(resolveConflictId?: string) {
    const targetHotelId = selectedHotelId || data?.selectedHotelId || data?.hotels[0]?.id;
    if (!targetHotelId || resyncing) return;

    setResyncing(true);
    if (resolveConflictId) setConflictBusyId(resolveConflictId);
    try {
      const res = await fetch("/api/ota-sync", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId: targetHotelId,
          channelName: "All Connected OTAs",
          categoryId: categoryFilter !== "all" ? categoryFilter : null,
          ...(resolveConflictId ? { resolveConflictId } : {}),
        }),
      });
      if (!res.ok) {
        showToast(await parseApiError(res, "OTA resync failed."), true);
        return;
      }
      showToast(
        resolveConflictId
          ? "OTA conflict resolved and inventory resynchronised."
          : "OTA inventory resynchronised with central availability.",
      );
      await fetchAvailability();
    } catch {
      showToast("Network error while triggering OTA resync.", true);
    } finally {
      setResyncing(false);
      setConflictBusyId(null);
    }
  }

  async function handleResolveOrIgnoreConflict(
    logId: string,
    conflictStatus: "resolved" | "ignored",
  ) {
    if (conflictBusyId) return;
    setConflictBusyId(logId);
    try {
      const res = await fetch(`/api/ota-sync/${encodeURIComponent(logId)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conflictStatus }),
      });
      if (!res.ok) {
        showToast(await parseApiError(res, `Failed to mark conflict as ${conflictStatus}.`), true);
        return;
      }
      showToast(
        conflictStatus === "resolved"
          ? "OTA conflict marked as resolved."
          : "OTA conflict ignored.",
      );
      await fetchAvailability();
    } catch {
      showToast("Network error while updating OTA conflict.", true);
    } finally {
      setConflictBusyId(null);
    }
  }

  function handleLogout(event: React.MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    fetch("/api/auth/sign-out", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }).finally(() => {
      router.replace("/login");
    });
  }

  const visibleRooms = useMemo(() => {
    const list = data?.rooms ?? [];
    return list.filter((room) => {
      if (stateFilter !== "all" && room.availabilityState !== stateFilter) return false;
      return true;
    });
  }, [data?.rooms, stateFilter]);

  const openConflicts = useMemo(
    () =>
      (data?.otaSyncLogs ?? []).filter(
        (log) => log.status === "conflict" && log.conflictStatus === "open",
      ),
    [data?.otaSyncLogs],
  );

  const selectedHotelObj = useMemo(
    () => (data?.hotels ?? []).find((h) => h.id === selectedHotelId) ?? null,
    [data?.hotels, selectedHotelId],
  );

  const totals = data?.totals ?? {
    total: 0,
    available: 0,
    reserved: 0,
    occupied: 0,
    blocked: 0,
    cleaning: 0,
    maintenance: 0,
  };

  const canAllocate = Boolean(data?.permissions.canAllocate);
  const canManageBlocks = Boolean(data?.permissions.canManageBlocks);
  const canUpdateStatus = Boolean(
    data?.permissions.canUpdateStatus ?? data?.permissions.canManageBlocks,
  );
  const canResyncOta = Boolean(data?.permissions.canResyncOta);
  const activeHotelIdForSync = selectedHotelId || data?.selectedHotelId || data?.hotels[0]?.id || "";

  // Automatic background OTA synchronisation (periodic + on tab focus).
  // Server-side room/allocation/block/status mutations already trigger immediate OTA recalculation.
  useEffect(() => {
    if (!canResyncOta || !activeHotelIdForSync) return;

    let cancelled = false;

    async function runAutoOtaSync() {
      if (cancelled || autoSyncInFlightRef.current || document.visibilityState !== "visible") {
        return;
      }
      autoSyncInFlightRef.current = true;
      try {
        const res = await fetch("/api/ota-sync", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hotelId: activeHotelIdForSync,
            channelName: "All Connected OTAs",
          }),
        });
        if (!cancelled && res.ok) {
          await fetchAvailability();
        }
      } catch {
        // Silent background retry on next interval
      } finally {
        autoSyncInFlightRef.current = false;
      }
    }

    const intervalId = window.setInterval(() => {
      void runAutoOtaSync();
    }, 60_000);

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        void runAutoOtaSync();
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [canResyncOta, activeHotelIdForSync, fetchAvailability]);

  const statusPills: Array<{
    key: "all" | RoomAvailabilityState;
    label: string;
    count: number;
    dotClass?: string;
  }> = [
    { key: "all", label: "All Rooms", count: totals.total },
    { key: "available", label: "Available", count: totals.available, dotClass: "bg-success" },
    { key: "occupied", label: "Occupied", count: totals.occupied, dotClass: "bg-info" },
    { key: "reserved", label: "Reserved", count: totals.reserved, dotClass: "bg-primary" },
    { key: "blocked", label: "Blocked", count: totals.blocked, dotClass: "bg-error" },
    { key: "cleaning", label: "Cleaning", count: totals.cleaning, dotClass: "bg-warning" },
    { key: "maintenance", label: "Maintenance", count: totals.maintenance, dotClass: "bg-error" },
  ];

  const hasActiveFilter =
    stateFilter !== "all" ||
    categoryFilter !== "all" ||
    floorFilter !== "all";

  return (
    <div className="min-h-screen flex bg-surface overflow-x-clip">
      <AdminSidebar
        activeHref="/dashboard/room-availability"
        companyName={companyName}
        logoUrl={logoUrl}
        mobileOpen={mobileSidebarOpen}
        onMobileClose={() => setMobileSidebarOpen(false)}
      />

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navigation Bar */}
        <header className="h-16 bg-surface-card border-b border-border px-gutter-xl flex items-center justify-between lg:justify-end gap-gutter-md sticky top-0 z-20">
          <button
            type="button"
            aria-label="Open navigation menu"
            onClick={() => setMobileSidebarOpen(true)}
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-control bg-surface-card text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="4" x2="20" y1="12" y2="12" />
              <line x1="4" x2="20" y1="6" y2="6" />
              <line x1="4" x2="20" y1="18" y2="18" />
            </svg>
          </button>

          <div className="flex items-center gap-gutter-md">
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                aria-label="Notifications"
                aria-expanded={notifOpen}
                onClick={(e) => {
                  e.stopPropagation();
                  setProfileOpen(false);
                  setNotifOpen((v) => !v);
                }}
                className="relative inline-flex items-center justify-center w-10 h-10 rounded-control bg-surface-card text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                  <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                </svg>
                {openConflicts.length > 0 ? (
                  <span aria-hidden="true" className="absolute top-1.5 right-1.5 inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-error text-on-primary font-supporting text-[10px] font-medium leading-none">
                    {openConflicts.length}
                  </span>
                ) : null}
              </button>
              {notifOpen ? (
                <div className="absolute right-0 mt-gutter-sm w-80 bg-surface-card border border-border rounded-card shadow-sm z-30 overflow-hidden">
                  <div className="px-gutter-lg py-gutter-md border-b border-border flex items-center justify-between">
                    <span className="font-body text-card-title text-on-surface">Notifications</span>
                    <span className="font-supporting text-supporting-sm text-primary">
                      {openConflicts.length} open conflict{openConflicts.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="px-gutter-lg py-gutter-md font-supporting text-supporting-sm text-on-surface-muted">
                    {openConflicts.length > 0
                      ? `${openConflicts.length} OTA inventory conflict(s) require attention.`
                      : "All OTA inventory channels are synchronised."}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="relative" ref={profileRef}>
              <button
                type="button"
                aria-label="User profile menu"
                aria-expanded={profileOpen}
                onClick={(e) => {
                  e.stopPropagation();
                  setNotifOpen(false);
                  setProfileOpen((v) => !v);
                }}
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-primary-container text-primary border border-border"
              >
                <span data-design-text-token="label-md" className="font-label text-label-md">
                  {initials}
                </span>
              </button>
              {profileOpen ? (
                <div className="absolute right-0 mt-gutter-sm w-48 bg-surface-card border border-border rounded-card shadow-sm py-gutter-xs z-30">
                  <Link
                    href="/dashboard/hotel-settings"
                    prefetch={false}
                    className="flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm text-on-surface hover:bg-surface-muted"
                  >
                    <span className="font-body text-body-md">Hotel Settings</span>
                  </Link>
                  <div className="my-gutter-xs border-t border-border" />
                  <a
                    href="#logout"
                    onClick={handleLogout}
                    className="flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm text-on-error-container hover:bg-error-container"
                  >
                    <span className="font-body text-body-md">Logout</span>
                  </a>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-gutter-xl flex flex-col gap-gutter-lg sm:gap-gutter-xl min-w-0">
          <div className="lg:sticky lg:top-16 lg:z-10 -mx-4 sm:-mx-gutter-xl -mt-4 sm:-mt-gutter-xl bg-surface px-4 sm:px-gutter-xl pt-4 sm:pt-gutter-xl pb-gutter-md flex flex-col gap-gutter-md sm:gap-gutter-lg">
            {/* Page Header */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-md">
            <div className="flex flex-1 flex-col gap-gutter-xs min-w-0">
              <h1 data-design-text-token="page-title" className="font-title text-page-title text-on-surface">
                Room Availability
              </h1>
              <p data-design-text-token="body-md" className="font-body text-body-md text-on-surface-muted">
                Live room availability &amp; operational status board for{" "}
                {selectedHotelObj ? selectedHotelObj.name : companyName || "V Convention"} (
                {formatDisplayDate(startDate)}).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:flex sm:flex-nowrap items-center gap-gutter-sm w-full lg:w-auto shrink-0">
              {/* Hotel Selector (Super Admin) or Assigned Hotel Badge */}
              {data?.isSuperAdmin && data.hotels.length > 0 ? (
                <Select
                  aria-label="Select Hotel"
                  value={selectedHotelId}
                  onChange={(e) => handleHotelChange(e.target.value)}
                  wrapperClassName="relative w-full sm:w-auto sm:max-w-[220px] shrink-0"
                  className="h-10 w-full pl-gutter-md pr-9 truncate rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
                  iconClassName="w-4 h-4 right-3"
                >
                  <option value="">All Authorised Hotels ({data.hotels.length})</option>
                  {data.hotels.map((hotel) => (
                    <option key={hotel.id} value={hotel.id}>
                      {hotel.name} ({hotel.code})
                    </option>
                  ))}
                </Select>
              ) : data?.hotels[0] ? (
                <span className="inline-flex items-center h-10 w-full sm:w-auto px-gutter-md rounded-control bg-surface-card border border-border font-label text-label-md text-on-surface whitespace-nowrap shrink-0 truncate">
                  {data.hotels[0].name}
                </span>
              ) : null}

              {/* Single Date Picker (defaults to current date) */}
              <div className="inline-flex items-center justify-between sm:justify-start h-10 w-full sm:w-auto px-gutter-md rounded-control bg-surface-card border border-border shrink-0">
                <label className="sr-only" htmlFor="avail-date">
                  Availability Date
                </label>
                <input
                  id="avail-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="w-full sm:w-auto bg-transparent border-0 p-0 text-on-surface font-label text-label-md tabular-nums focus:outline-none focus:ring-0"
                />
              </div>

              <Link
                href="/dashboard/walk-in-booking"
                prefetch={false}
                className="inline-flex items-center justify-center gap-gutter-sm h-10 w-full sm:w-auto px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 whitespace-nowrap shrink-0"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14" />
                  <path d="M12 5v14" />
                </svg>
                <span data-design-text-token="label-md" className="font-label text-label-md">
                  Walk-In Booking
                </span>
              </Link>
            </div>
          </div>

            {/* Status Summary Pills & Filters */}
            <section
              aria-label="Availability Filters"
              className="bg-surface-card border border-border rounded-card p-3 sm:p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-gutter-md">
                <div
                  className="flex flex-wrap items-center gap-1.5 sm:gap-gutter-sm"
                  role="group"
                  aria-label="Filter by Room Status"
                >
                  {statusPills.map((pill) => {
                    const isActive = stateFilter === pill.key;
                    return (
                      <button
                        key={pill.key}
                        type="button"
                        onClick={() => setStateFilter(isActive && pill.key !== "all" ? "all" : pill.key)}
                        className={
                          isActive
                            ? "inline-flex items-center gap-1.5 h-8 sm:h-9 px-2.5 sm:px-gutter-md rounded-full bg-primary-container text-on-primary-container border border-primary/20 font-label text-xs sm:text-label-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                            : "inline-flex items-center gap-1.5 h-8 sm:h-9 px-2.5 sm:px-gutter-md rounded-full bg-surface text-on-surface border border-border hover:bg-surface-muted font-supporting text-xs sm:text-supporting-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                        }
                      >
                        {pill.dotClass ? (
                          <span className={`w-2 h-2 rounded-full ${pill.dotClass}`} aria-hidden="true" />
                        ) : null}
                        <span>{pill.label}</span>
                        <span
                          className={`tabular-nums ${
                            isActive ? "font-supporting text-xs sm:text-supporting-sm" : "text-on-surface-muted"
                          }`}
                        >
                          {pill.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-gutter-sm w-full xl:w-auto">
                  <Select
                    aria-label="Filter by Room Category"
                    value={categoryFilter}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    wrapperClassName="relative w-full sm:w-auto"
                    className="h-9 w-full pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
                    iconClassName="w-4 h-4 right-3"
                  >
                    <option value="all">All Categories</option>
                    {(data?.categories ?? []).map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </Select>

                  <Select
                    aria-label="Filter by Floor"
                    value={floorFilter}
                    onChange={(e) => handleFloorChange(e.target.value)}
                    wrapperClassName="relative w-full sm:w-auto"
                    className="h-9 w-full pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
                    iconClassName="w-4 h-4 right-3"
                  >
                    <option value="all">All Floors</option>
                    {(data?.floors ?? []).map((fl) => (
                      <option key={fl} value={fl}>
                        {fl}
                      </option>
                    ))}
                  </Select>

                  {hasActiveFilter ? (
                    <button
                      type="button"
                      onClick={() => {
                        setStateFilter("all");
                        setCategoryFilter("all");
                        setFloorFilter("all");
                        void fetchAvailability({ categoryId: "all", floor: "all" });
                      }}
                      className="col-span-2 sm:col-span-1 h-9 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface-muted hover:text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm"
                    >
                      Reset
                    </button>
                  ) : null}
                </div>
              </div>
            </section>
          </div>

          {/* API load error */}
          {loadError ? (
            <div
              role="alert"
              className="rounded-card border border-error/30 bg-error-container px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md text-on-error-container"
            >
              <span className="font-body text-body-md">{loadError}</span>
              <button
                type="button"
                onClick={() => void fetchAvailability()}
                className="h-8 px-gutter-md rounded-control border border-error/40 bg-surface-card text-on-error-container hover:bg-error-container font-supporting text-supporting-sm"
              >
                Retry
              </button>
            </div>
          ) : null}

          {/* OTA Availability Conflicts Alert Banner */}
          {openConflicts.length > 0 ? (
            <section
              aria-label="Open OTA Inventory Conflicts"
              className="bg-error-container/60 border border-error/30 rounded-card p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div className="flex flex-wrap items-center justify-between gap-gutter-md">
                <div className="flex items-center gap-gutter-sm">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-error text-on-primary font-label text-supporting-sm tabular-nums">
                    {openConflicts.length}
                  </span>
                  <div>
                    <h2 className="font-label text-label-md text-on-error-container">
                      Open OTA Inventory Conflict{openConflicts.length === 1 ? "" : "s"} Detected
                    </h2>
                    <p className="font-supporting text-supporting-sm text-on-error-container/80">
                      Central inventory remains authoritative. Resync or mark conflicts resolved/ignored below.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-gutter-sm">
                {openConflicts.map((conflict) => {
                  const isBusy = conflictBusyId === conflict.id;
                  return (
                    <div
                      key={conflict.id}
                      className="bg-surface-card border border-border rounded-control px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-gutter-sm">
                          <span className="font-label text-label-md text-on-surface">
                            {conflict.channelName}
                          </span>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-error-container text-on-error-container font-supporting text-supporting-sm tabular-nums">
                            Central: {conflict.centralAvailableCount} vs OTA:{" "}
                            {conflict.otaReportedCount ?? "—"}
                          </span>
                          <span className="font-supporting text-supporting-sm text-on-surface-muted tabular-nums">
                            {formatDateTime(conflict.createdAt)}
                          </span>
                        </div>
                        {conflict.conflictDetails ? (
                          <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                            {conflict.conflictDetails}
                          </p>
                        ) : null}
                      </div>

                      {canResyncOta ? (
                        <div className="flex flex-wrap items-center gap-gutter-xs shrink-0">
                          <button
                            type="button"
                            disabled={isBusy || resyncing}
                            onClick={() => void handleResyncOta(conflict.id)}
                            className="h-8 px-gutter-md rounded-control bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-50 font-supporting text-supporting-sm"
                          >
                            Resync &amp; Resolve
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleResolveOrIgnoreConflict(conflict.id, "resolved")}
                            className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-success-container hover:bg-success-container disabled:opacity-50 font-supporting text-supporting-sm"
                          >
                            Mark Resolved
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleResolveOrIgnoreConflict(conflict.id, "ignored")}
                            className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface-muted hover:bg-surface-muted disabled:opacity-50 font-supporting text-supporting-sm"
                          >
                            Ignore
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* Visual 4-Column Room-Tile Grid */}
          {loading && !data ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-lg">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-36 bg-surface-card border border-border rounded-card p-gutter-lg animate-pulse"
                />
              ))}
            </div>
          ) : visibleRooms.length === 0 ? (
            <section className="bg-surface-card border border-border rounded-card p-10 text-center flex flex-col items-center gap-gutter-sm">
              <p className="font-section text-section-heading text-on-surface">
                No matching rooms found
              </p>
              <p className="font-body text-body-md text-on-surface-muted">
                Try adjusting the date range, hotel selection, status pill, or category/floor filters.
              </p>
            </section>
          ) : (
            <section
              aria-label="Live Room Status Grid"
              className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-lg transition-opacity ${
                loading ? "opacity-60" : "opacity-100"
              }`}
            >
              {visibleRooms.map((room) => {
                const firstAllocation = room.overlappingAllocations[0] ?? null;
                const firstBlock = room.overlappingBlocks[0] ?? null;

                return (
                  <article
                    key={room.id}
                    className="room-tile bg-surface-card border border-border rounded-card p-gutter-lg flex flex-col justify-between gap-gutter-md"
                  >
                    <div className="flex items-start justify-between gap-gutter-sm">
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-gutter-sm">
                          <button
                            type="button"
                            onClick={() => void openDetailsModal(room.id)}
                            className="font-section text-section-heading text-on-surface hover:text-primary tabular-nums text-left"
                          >
                            {room.roomNumber}
                          </button>
                          <span className="font-supporting text-supporting-sm text-on-surface-muted truncate">
                            {room.categoryName}
                          </span>
                        </div>
                        <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5 truncate">
                          {room.floor}
                          {room.location ? ` • ${room.location}` : ""}
                        </p>
                      </div>

                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full font-supporting text-supporting-sm shrink-0 ${getAvailabilityBadgeClass(
                          room.availabilityState,
                        )}`}
                      >
                        {AVAILABILITY_STATE_LABELS[room.availabilityState]}
                      </span>
                    </div>

                    {/* Footer Row: Contextual Info (left) + Action Button (right) */}
                    <div className="pt-gutter-md border-t border-border flex items-center justify-between gap-gutter-sm">
                      <span
                        className="font-supporting text-supporting-sm text-on-surface-muted truncate min-w-0"
                        title={
                          room.availabilityState === "cleaning" ||
                          room.availabilityState === "maintenance"
                            ? room.assignedManagerName
                              ? `Assigned: ${room.assignedManagerName}`
                              : firstBlock
                                ? `${ROOM_BLOCK_REASON_LABELS[firstBlock.reason]} • Until ${formatDisplayDate(firstBlock.endDate)}`
                                : "Assigned: Unassigned"
                            : firstAllocation
                              ? `${firstAllocation.guestName} • ${
                                  room.availabilityState === "reserved"
                                    ? `In ${formatDisplayDate(firstAllocation.checkInDate)}`
                                    : `Out ${formatDisplayDate(firstAllocation.checkOutDate)}`
                                }`
                              : firstBlock
                                ? `${ROOM_BLOCK_REASON_LABELS[firstBlock.reason]} • Until ${formatDisplayDate(firstBlock.endDate)}`
                                : undefined
                        }
                      >
                        {room.availabilityState === "cleaning" ||
                        room.availabilityState === "maintenance"
                          ? room.assignedManagerName
                            ? `Assigned: ${formatShortManagerName(room.assignedManagerName)}`
                            : firstBlock
                              ? `${ROOM_BLOCK_REASON_LABELS[firstBlock.reason]} • ${formatDisplayDate(firstBlock.endDate)}`
                              : "Assigned: Unassigned"
                          : firstAllocation
                            ? `${firstAllocation.guestName} • ${
                                room.availabilityState === "reserved"
                                  ? `In ${formatDisplayDate(firstAllocation.checkInDate)}`
                                  : `Out ${formatDisplayDate(firstAllocation.checkOutDate)}`
                              }`
                            : firstBlock
                              ? `${ROOM_BLOCK_REASON_LABELS[firstBlock.reason]} • ${formatDisplayDate(firstBlock.endDate)}`
                              : room.availabilityState === "available"
                                ? "Inspected • Ready"
                                : "Out of service"}
                      </span>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {room.availabilityState === "available" ? (
                          canAllocate ? (
                            <Link
                              href={`/dashboard/walk-in-booking?hotelId=${encodeURIComponent(room.hotelId)}&categoryId=${encodeURIComponent(room.categoryId)}&roomId=${encodeURIComponent(room.id)}&checkInDate=${encodeURIComponent(startDate)}&checkOutDate=${encodeURIComponent(endDate)}`}
                              prefetch={false}
                              className="inline-flex items-center justify-center h-8 px-3 rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-supporting-sm whitespace-nowrap"
                            >
                              Quick Book
                            </Link>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void openDetailsModal(room.id)}
                              className="inline-flex items-center justify-center h-8 px-3 rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-supporting-sm whitespace-nowrap"
                            >
                              View
                            </button>
                          )
                        ) : room.availabilityState === "reserved" ? (
                          canUpdateStatus || canAllocate ? (
                            <button
                              type="button"
                              onClick={() =>
                                setStatusConfirmTarget({
                                  room,
                                  targetStatus: "occupied",
                                  title: `Check-In Room ${room.roomNumber}`,
                                  description: firstAllocation
                                    ? `Confirm check-in for ${firstAllocation.guestName} and mark Room ${room.roomNumber} as Occupied.`
                                    : `Confirm guest check-in and mark Room ${room.roomNumber} as Occupied.`,
                                })
                              }
                              className="inline-flex items-center justify-center h-8 px-3 rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-supporting-sm whitespace-nowrap"
                            >
                              Check-In
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void openDetailsModal(room.id)}
                              className="inline-flex items-center justify-center h-8 px-3 rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-supporting-sm whitespace-nowrap"
                            >
                              View Stay
                            </button>
                          )
                        ) : room.availabilityState === "occupied" ? (
                          <button
                            type="button"
                            onClick={() => void openDetailsModal(room.id)}
                            className="inline-flex items-center justify-center h-8 px-3 rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-supporting-sm whitespace-nowrap"
                          >
                            View Stay
                          </button>
                        ) : room.availabilityState === "cleaning" ||
                          room.availabilityState === "maintenance" ? (
                          firstBlock && canManageBlocks ? (
                            <button
                              type="button"
                              onClick={() => {
                                setReleaseTarget({
                                  roomNumber: room.roomNumber,
                                  block: firstBlock,
                                });
                                setReleaseRemarks("");
                              }}
                              className="inline-flex items-center justify-center h-8 px-3 rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-supporting-sm whitespace-nowrap"
                            >
                              Mark Ready
                            </button>
                          ) : canUpdateStatus ? (
                            <button
                              type="button"
                              onClick={() =>
                                setStatusConfirmTarget({
                                  room,
                                  targetStatus: "available",
                                  title: `Mark Room ${room.roomNumber} Ready`,
                                  description:
                                    room.availabilityState === "cleaning"
                                      ? "Confirm housekeeping is complete and mark this room Available."
                                      : "Confirm maintenance is finished and return this room to Available.",
                                })
                              }
                              className="inline-flex items-center justify-center h-8 px-3 rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-supporting-sm whitespace-nowrap"
                            >
                              Mark Ready
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void openDetailsModal(room.id)}
                              className="inline-flex items-center justify-center h-8 px-3 rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-supporting-sm whitespace-nowrap"
                            >
                              View
                            </button>
                          )
                        ) : firstBlock && canManageBlocks ? (
                          <button
                            type="button"
                            onClick={() => {
                              setReleaseTarget({
                                roomNumber: room.roomNumber,
                                block: firstBlock,
                              });
                              setReleaseRemarks("");
                            }}
                            className="inline-flex items-center justify-center h-8 px-3 rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-supporting-sm whitespace-nowrap"
                          >
                            Release
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void openDetailsModal(room.id)}
                            className="inline-flex items-center justify-center h-8 px-3 rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-supporting-sm whitespace-nowrap"
                          >
                            View
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </main>
      </div>

      {/* Quick Allocate Modal */}
      {allocateRoom ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="allocate-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-gutter-lg"
          onClick={() => setAllocateRoom(null)}
        >
          <div
            className="w-full max-w-lg bg-surface-card border border-border rounded-card shadow-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-gutter-xl py-gutter-lg border-b border-border flex items-center justify-between">
              <div>
                <h2 id="allocate-modal-title" className="font-section text-section-heading text-on-surface">
                  Quick Allocate — Room {allocateRoom.roomNumber}
                </h2>
                <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                  {allocateRoom.categoryName} • {allocateRoom.floor}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setAllocateRoom(null)}
                className="w-8 h-8 inline-flex items-center justify-center rounded-control text-on-surface-muted hover:bg-surface-muted"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAllocateSubmit} className="p-gutter-xl flex flex-col gap-gutter-md">
              {allocError ? (
                <div className="rounded-control bg-error-container px-gutter-md py-gutter-sm font-supporting text-supporting-sm text-on-error-container">
                  {allocError}
                </div>
              ) : null}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <div className="flex flex-col gap-1">
                  <label htmlFor="alloc-code" className="font-label text-label-md text-on-surface">
                    Reservation Code *
                  </label>
                  <input
                    id="alloc-code"
                    type="text"
                    required
                    value={allocCode}
                    onChange={(e) => setAllocCode(e.target.value)}
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="alloc-guest" className="font-label text-label-md text-on-surface">
                    Guest Name *
                  </label>
                  <input
                    id="alloc-guest"
                    type="text"
                    required
                    value={allocGuestName}
                    onChange={(e) => setAllocGuestName(e.target.value)}
                    placeholder="Full name"
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="alloc-checkin" className="font-label text-label-md text-on-surface">
                    Check-In *
                  </label>
                  <input
                    id="alloc-checkin"
                    type="date"
                    required
                    value={allocCheckIn}
                    onChange={(e) => setAllocCheckIn(e.target.value)}
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="alloc-checkout" className="font-label text-label-md text-on-surface">
                    Check-Out *
                  </label>
                  <input
                    id="alloc-checkout"
                    type="date"
                    required
                    value={allocCheckOut}
                    onChange={(e) => setAllocCheckOut(e.target.value)}
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="alloc-source" className="font-label text-label-md text-on-surface">
                    Booking Source
                  </label>
                  <Select
                    id="alloc-source"
                    value={allocSource}
                    onChange={(e) => setAllocSource(e.target.value as AllocationSource)}
                    wrapperClassName="relative w-full"
                    className="h-10 w-full pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary"
                    iconClassName="w-4 h-4 right-3"
                  >
                    {ALLOCATION_SOURCES.map((src) => (
                      <option key={src} value={src}>
                        {SOURCE_LABELS[src]}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="alloc-status" className="font-label text-label-md text-on-surface">
                    Allocation State
                  </label>
                  <Select
                    id="alloc-status"
                    value={allocStatus}
                    onChange={(e) => setAllocStatus(e.target.value as "confirmed" | "checked_in")}
                    wrapperClassName="relative w-full"
                    className="h-10 w-full pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary"
                    iconClassName="w-4 h-4 right-3"
                  >
                    <option value="confirmed">Reserved (Confirmed)</option>
                    <option value="checked_in">Occupied (Checked In)</option>
                  </Select>
                </div>
              </div>

              {allocSource === "ota" ? (
                <div className="flex flex-col gap-1">
                  <label htmlFor="alloc-channel" className="font-label text-label-md text-on-surface">
                    OTA Channel Name
                  </label>
                  <input
                    id="alloc-channel"
                    type="text"
                    value={allocChannel}
                    onChange={(e) => setAllocChannel(e.target.value)}
                    placeholder="e.g. Booking.com, MakeMyTrip"
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary"
                  />
                </div>
              ) : null}

              <div className="flex flex-col gap-1">
                <label htmlFor="alloc-notes" className="font-label text-label-md text-on-surface">
                  Notes (Optional)
                </label>
                <input
                  id="alloc-notes"
                  type="text"
                  value={allocNotes}
                  onChange={(e) => setAllocNotes(e.target.value)}
                  placeholder="Special requests or arrival time..."
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary"
                />
              </div>

              <div className="pt-gutter-md border-t border-border flex items-center justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setAllocateRoom(null)}
                  className="h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={allocSubmitting}
                  className="h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-md"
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
          role="dialog"
          aria-modal="true"
          aria-labelledby="block-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-gutter-lg"
          onClick={() => setBlockRoom(null)}
        >
          <div
            className="w-full max-w-md bg-surface-card border border-border rounded-card shadow-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-gutter-xl py-gutter-lg border-b border-border flex items-center justify-between">
              <div>
                <h2 id="block-modal-title" className="font-section text-section-heading text-on-surface">
                  Block Room {blockRoom.roomNumber}
                </h2>
                <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                  Prevent bookings for maintenance or operational hold.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setBlockRoom(null)}
                className="w-8 h-8 inline-flex items-center justify-center rounded-control text-on-surface-muted hover:bg-surface-muted"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleBlockSubmit} className="p-gutter-xl flex flex-col gap-gutter-md">
              {blockError ? (
                <div className="rounded-control bg-error-container px-gutter-md py-gutter-sm font-supporting text-supporting-sm text-on-error-container">
                  {blockError}
                </div>
              ) : null}

              <div className="flex flex-col gap-1">
                <label htmlFor="blk-reason" className="font-label text-label-md text-on-surface">
                  Blocking Reason *
                </label>
                <Select
                  id="blk-reason"
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value as RoomBlockReason)}
                  wrapperClassName="relative w-full"
                  className="h-10 w-full pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary"
                  iconClassName="w-4 h-4 right-3"
                >
                  {ROOM_BLOCK_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {ROOM_BLOCK_REASON_LABELS[r]}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-gutter-md">
                <div className="flex flex-col gap-1">
                  <label htmlFor="blk-start" className="font-label text-label-md text-on-surface">
                    Start Date *
                  </label>
                  <input
                    id="blk-start"
                    type="date"
                    required
                    value={blockStart}
                    onChange={(e) => setBlockStart(e.target.value)}
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="blk-end" className="font-label text-label-md text-on-surface">
                    End Date *
                  </label>
                  <input
                    id="blk-end"
                    type="date"
                    required
                    value={blockEnd}
                    onChange={(e) => setBlockEnd(e.target.value)}
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="blk-remarks" className="font-label text-label-md text-on-surface">
                  Remarks (Optional)
                </label>
                <textarea
                  id="blk-remarks"
                  rows={2}
                  value={blockRemarks}
                  onChange={(e) => setBlockRemarks(e.target.value)}
                  placeholder="Maintenance ticket or hold remarks..."
                  className="p-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary"
                />
              </div>

              <div className="pt-gutter-md border-t border-border flex items-center justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setBlockRoom(null)}
                  className="h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={blockSubmitting}
                  className="h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-md"
                >
                  {blockSubmitting ? "Blocking..." : "Confirm Block"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Release Block Confirmation Modal */}
      {releaseTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="release-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-gutter-lg"
          onClick={() => setReleaseTarget(null)}
        >
          <div
            className="w-full max-w-md bg-surface-card border border-border rounded-card shadow-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-gutter-xl py-gutter-lg border-b border-border">
              <h2 id="release-modal-title" className="font-section text-section-heading text-on-surface">
                Release Block — Room {releaseTarget.roomNumber}
              </h2>
              <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                Release active {ROOM_BLOCK_REASON_LABELS[releaseTarget.block.reason]} block (
                {formatDisplayDate(releaseTarget.block.startDate)}–
                {formatDisplayDate(releaseTarget.block.endDate)}).
              </p>
            </div>
            <div className="p-gutter-xl flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-1">
                <label htmlFor="rel-remarks" className="font-label text-label-md text-on-surface">
                  Release Remarks (Optional)
                </label>
                <input
                  id="rel-remarks"
                  type="text"
                  value={releaseRemarks}
                  onChange={(e) => setReleaseRemarks(e.target.value)}
                  placeholder="e.g. Repair completed and inspected"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary"
                />
              </div>
              <div className="pt-gutter-md border-t border-border flex items-center justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setReleaseTarget(null)}
                  className="h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={releaseSubmitting}
                  onClick={() => void handleConfirmReleaseBlock()}
                  className="h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-md"
                >
                  {releaseSubmitting ? "Releasing..." : "Release Block"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Status Change Confirmation Modal */}
      {statusConfirmTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="status-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-gutter-lg"
          onClick={() => setStatusConfirmTarget(null)}
        >
          <div
            className="w-full max-w-md bg-surface-card border border-border rounded-card shadow-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-gutter-xl py-gutter-lg border-b border-border">
              <h2 id="status-confirm-title" className="font-section text-section-heading text-on-surface">
                {statusConfirmTarget.title}
              </h2>
              <p className="font-body text-body-md text-on-surface-muted mt-1">
                {statusConfirmTarget.description}
              </p>
            </div>
            <div className="px-gutter-xl py-gutter-md flex items-center justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setStatusConfirmTarget(null)}
                className="h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={statusSubmitting}
                onClick={() => void handleConfirmStatusChange()}
                className="h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-md"
              >
                {statusSubmitting ? "Updating..." : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Room Details Drawer / Modal */}
      {detailsRoomId ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="details-drawer-title"
          className="fixed inset-0 z-50 flex justify-end bg-on-surface/40"
          onClick={() => setDetailsRoomId(null)}
        >
          <div
            className="w-full max-w-xl h-full bg-surface-card border-l border-border shadow-xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-gutter-xl py-gutter-lg border-b border-border flex items-center justify-between shrink-0">
              <div>
                <h2 id="details-drawer-title" className="font-section text-section-heading text-on-surface">
                  {detailsData ? `Room ${detailsData.room.roomNumber}` : "Room Details"}
                </h2>
                {detailsData ? (
                  <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                    {detailsData.room.hotelName} • {detailsData.room.categoryName} •{" "}
                    {detailsData.room.floor}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                aria-label="Close details"
                onClick={() => setDetailsRoomId(null)}
                className="w-8 h-8 inline-flex items-center justify-center rounded-control text-on-surface-muted hover:bg-surface-muted"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-gutter-xl flex flex-col gap-gutter-xl">
              {detailsLoading ? (
                <p className="font-body text-body-md text-on-surface-muted">
                  Loading room details...
                </p>
              ) : detailsError ? (
                <div className="rounded-control bg-error-container px-gutter-md py-gutter-sm font-body text-body-md text-on-error-container">
                  {detailsError}
                </div>
              ) : detailsData ? (
                <>
                  {/* Allocations */}
                  <section className="flex flex-col gap-gutter-sm">
                    <h3 className="font-label text-label-md text-on-surface">
                      Room Allocations ({detailsData.allocations.length})
                    </h3>
                    {detailsData.allocations.length === 0 ? (
                      <p className="font-supporting text-supporting-sm text-on-surface-muted p-gutter-md rounded-control bg-surface border border-border">
                        No allocations recorded for this room.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-gutter-sm">
                        {detailsData.allocations.map((alloc) => (
                          <div
                            key={alloc.id}
                            className="p-gutter-md rounded-control bg-surface border border-border flex flex-col gap-1"
                          >
                            <div className="flex items-center justify-between gap-gutter-sm">
                              <span className="font-label text-label-md text-on-surface">
                                {alloc.guestName} ({alloc.reservationCode})
                              </span>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full font-supporting text-supporting-sm ${getSourceBadgeClass(
                                  alloc.source,
                                )}`}
                              >
                                {alloc.source === "ota" && alloc.channelName
                                  ? alloc.channelName
                                  : SOURCE_LABELS[alloc.source]}
                              </span>
                            </div>
                            <span className="font-supporting text-supporting-sm text-on-surface-muted tabular-nums">
                              {formatDisplayDate(alloc.checkInDate)} →{" "}
                              {formatDisplayDate(alloc.checkOutDate)} • Status: {alloc.status}
                            </span>
                            {alloc.notes ? (
                              <span className="font-supporting text-supporting-sm text-on-surface">
                                {alloc.notes}
                              </span>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Blocks */}
                  <section className="flex flex-col gap-gutter-sm">
                    <h3 className="font-label text-label-md text-on-surface">
                      Maintenance &amp; Room Blocks ({detailsData.blocks.length})
                    </h3>
                    {detailsData.blocks.length === 0 ? (
                      <p className="font-supporting text-supporting-sm text-on-surface-muted p-gutter-md rounded-control bg-surface border border-border">
                        No active or historical blocks for this room.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-gutter-sm">
                        {detailsData.blocks.map((blk) => (
                          <div
                            key={blk.id}
                            className="p-gutter-md rounded-control bg-surface border border-border flex flex-wrap items-start justify-between gap-gutter-sm"
                          >
                            <div className="flex flex-col gap-0.5">
                              <div className="flex items-center gap-gutter-sm">
                                <span className="font-label text-label-md text-on-surface">
                                  {ROOM_BLOCK_REASON_LABELS[blk.reason]}
                                </span>
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full font-supporting text-supporting-sm ${
                                    blk.status === "active"
                                      ? "bg-error-container text-on-error-container"
                                      : "bg-surface-muted text-on-surface-muted"
                                  }`}
                                >
                                  {blk.status}
                                </span>
                              </div>
                              <span className="font-supporting text-supporting-sm text-on-surface-muted tabular-nums">
                                {formatDisplayDate(blk.startDate)} → {formatDisplayDate(blk.endDate)}
                              </span>
                              {blk.remarks ? (
                                <span className="font-supporting text-supporting-sm text-on-surface">
                                  {blk.remarks}
                                </span>
                              ) : null}
                            </div>

                            {blk.status === "active" && canManageBlocks ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setReleaseTarget({
                                    roomNumber: detailsData.room.roomNumber,
                                    block: {
                                      id: blk.id,
                                      hotelId: detailsData.room.hotelId,
                                      roomId: detailsData.room.id,
                                      reason: blk.reason,
                                      startDate: blk.startDate,
                                      endDate: blk.endDate,
                                      remarks: blk.remarks,
                                      status: blk.status,
                                    },
                                  });
                                  setReleaseRemarks("");
                                }}
                                className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-success-container hover:bg-success-container font-supporting text-supporting-sm"
                              >
                                Release
                              </button>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Status History */}
                  <section className="flex flex-col gap-gutter-sm">
                    <h3 className="font-label text-label-md text-on-surface">
                      Status Modification History
                    </h3>
                    {detailsData.statusHistory.length === 0 ? (
                      <p className="font-supporting text-supporting-sm text-on-surface-muted p-gutter-md rounded-control bg-surface border border-border">
                        No status changes recorded yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-border border border-border rounded-control overflow-hidden">
                        {detailsData.statusHistory.map((h) => (
                          <div
                            key={h.id}
                            className="p-gutter-md bg-surface-card flex items-start justify-between gap-gutter-sm"
                          >
                            <div className="flex flex-col gap-0.5">
                              <span className="font-label text-label-md text-on-surface">
                                {h.previousStatus ? `${ROOM_STATUS_LABELS[h.previousStatus]} → ` : ""}
                                {ROOM_STATUS_LABELS[h.newStatus]}
                              </span>
                              {h.reason ? (
                                <span className="font-supporting text-supporting-sm text-on-surface-muted">
                                  {h.reason}
                                </span>
                              ) : null}
                            </div>
                            <div className="text-right shrink-0">
                              <span className="font-supporting text-supporting-sm text-on-surface block">
                                {h.changedByName || h.changedByEmail || h.source}
                              </span>
                              <span className="font-supporting text-supporting-sm text-on-surface-muted tabular-nums">
                                {formatDateTime(h.createdAt)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {canManageBlocks && detailsData.room.status === "available" ? (
                    <div className="pt-gutter-md border-t border-border flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          const targetTile = (data?.rooms ?? []).find(
                            (r) => r.id === detailsData.room.id,
                          );
                          setDetailsRoomId(null);
                          if (targetTile) openBlockModal(targetTile);
                        }}
                        className="inline-flex items-center justify-center h-9 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-supporting-sm"
                      >
                        Block Room
                      </button>
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* Toast */}
      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 right-6 z-50 px-gutter-lg py-gutter-md rounded-control border shadow-md font-label text-label-md ${
            toast.isError
              ? "bg-error-container text-on-error-container border-error/30"
              : "bg-success-container text-on-success-container border-success/30"
          }`}
        >
          {toast.message}
        </div>
      ) : null}
    </div>
  );
}
