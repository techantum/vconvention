"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pagination } from "@/components/ui/pagination";
import { AdminSidebar } from "@/components/dashboard/admin-sidebar";
import { PermissionGate } from "@/components/permissions/permission-gate";
import {
  FALLBACK_HOTELS,
  INITIAL_ROOM_INVENTORY,
  ROOM_BLOCK_REASONS,
  ROOM_CATEGORIES,
  ROOM_STATUSES,
  addDaysIsoDate,
  buildFloorOptions,
  consumeRoomInventoryFlashToast,
  defaultHousekeepingStatus,
  filterRooms,
  getActiveBlocks,
  getAllowedTargetStatuses,
  isValidStatusTransition,
  loadRoomInventory,
  loadSelectedHotelKey,
  saveRoomInventory,
  saveSelectedHotelKey,
  todayIsoDate,
  validateRoomBlockForm,
  type FallbackHotelOption,
  type HousekeepingStatus,
  type RoomBlockFormValues,
  type AssignedRoomAssetAmenity,
  type RoomBlockReason,
  type RoomBlockRecord,
  type RoomRecord,
  type RoomStatus,
} from "./room-inventory-data";

type RoomInventoryClientProps = {
  companyName: string;
  logoUrl: string | null;
  userName?: string | null;
};

type NavGroupKey =
  | "dashboard"
  | "hotel-management"
  | "reservations"
  | "ota"
  | "room-operations"
  | "payments"
  | "users"
  | "reports"
  | "settings";

const DEFAULT_PAGE_SIZE = 5;

function formatTimestampNow(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

function getStatusBadgeClasses(status: RoomStatus): string {
  switch (status) {
    case "Available":
      return "bg-success-container text-on-success-container";
    case "Reserved":
      return "bg-primary-container text-on-primary-container";
    case "Occupied":
      return "bg-info-container text-on-info-container";
    case "Cleaning":
      return "bg-warning-container text-on-warning-container";
    case "Maintenance":
      return "bg-error-container text-on-error-container";
  }
}

function getHousekeepingBadgeClasses(status: HousekeepingStatus): string {
  switch (status) {
    case "Clean & Inspected":
      return "bg-success-container text-on-success-container";
    case "Dirty / Turnover Pending":
      return "bg-warning-container text-on-warning-container";
    case "Inspecting":
      return "bg-info-container text-on-info-container";
    case "Under Maintenance":
      return "bg-error-container text-on-error-container";
  }
}

function AlignedSelect({
  id,
  ariaLabel,
  value,
  disabled,
  onChange,
  selectClassName = "w-full sm:w-auto",
  wrapperClassName = "relative inline-flex items-center",
  children,
}: {
  id?: string;
  ariaLabel?: string;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  selectClassName?: string;
  wrapperClassName?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className={wrapperClassName}>
      <select
        id={id}
        aria-label={ariaLabel}
        aria-expanded={open}
        value={value}
        disabled={disabled}
        onMouseDown={() => setOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (["ArrowDown", "ArrowUp", " ", "Enter"].includes(e.key)) setOpen(true);
          else if (e.key === "Escape" || e.key === "Tab") setOpen(false);
        }}
        onChange={(e) => {
          setOpen(false);
          onChange(e.target.value);
        }}
        onBlur={() => setOpen(false)}
        style={{ backgroundImage: "none" }}
        className={`appearance-none h-10 pl-3 pr-8 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${selectClassName}`}
      >
        {children}
      </select>
      <svg
        className={`w-4 h-4 text-on-surface-muted pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 transition-transform duration-state-change ${
          open ? "rotate-180" : ""
        }`}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </div>
  );
}

export function RoomInventoryClient({
  companyName,
  logoUrl,
  userName,
}: RoomInventoryClientProps) {
  const router = useRouter();
  const actorName = userName?.trim() || "Super Admin";
  const initials =
    actorName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "SA";

  // Shell UI state (matches original Stitch sidebar & header)
  const [logoError, setLogoError] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<NavGroupKey, boolean>>({
    dashboard: false,
    "hotel-management": true,
    reservations: false,
    ota: false,
    "room-operations": false,
    payments: false,
    users: false,
    reports: false,
    settings: false,
  });
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  // Room Inventory state (local dummy data synced with Add / Edit Room page)
  const [rooms, setRooms] = useState<RoomRecord[]>(() => INITIAL_ROOM_INVENTORY);
  const [hotels, setHotels] = useState<FallbackHotelOption[]>([...FALLBACK_HOTELS]);
  const [hotelsLoading, setHotelsLoading] = useState(true);
  const [selectedHotelKey, setSelectedHotelKey] = useState<string>(FALLBACK_HOTELS[0].code);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [floorFilter, setFloorFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  // Toast feedback
  const [toast, setToast] = useState<{ message: string; isError?: boolean } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Room Details modal state
  const [detailsRoomId, setDetailsRoomId] = useState<string | null>(null);
  const [quickStatusTarget, setQuickStatusTarget] = useState<RoomStatus>("Available");
  const [quickStatusReason, setQuickStatusReason] = useState("");

  // Block Room modal state
  const [blockModalRoomId, setBlockModalRoomId] = useState<string | null>(null);
  const [blockForm, setBlockForm] = useState<RoomBlockFormValues>({
    reason: "Maintenance",
    startDate: todayIsoDate(),
    endDate: addDaysIsoDate(todayIsoDate(), 2),
    remarks: "",
  });
  const [blockFormErrors, setBlockFormErrors] = useState<Record<string, string>>({});

  // Release Block modal state
  const [releaseTarget, setReleaseTarget] = useState<{
    roomId: string;
    block: RoomBlockRecord;
  } | null>(null);
  const [releaseRemarks, setReleaseRemarks] = useState("");

  function showToast(message: string, isError = false) {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, isError });
    toastTimerRef.current = setTimeout(() => setToast(null), 3500);
  }

  function updateRooms(updater: (prev: RoomRecord[]) => RoomRecord[]) {
    setRooms((prev) => {
      const next = updater(prev);
      saveRoomInventory(next);
      return next;
    });
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setRooms(loadRoomInventory());
      const savedHotel = loadSelectedHotelKey();
      if (savedHotel) {
        setSelectedHotelKey(savedHotel);
      }
      const flash = consumeRoomInventoryFlashToast();
      if (flash) {
        showToast(flash);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    let active = true;
    async function loadHotels() {
      try {
        const res = await fetch("/api/hotels?status=active", {
          credentials: "same-origin",
        });
        const body = (await res.json().catch(() => null)) as {
          ok?: boolean;
          data?: {
            hotels?: Array<{
              id: string;
              code: string;
              name: string;
              totalFloors?: number | null;
            }>;
          };
        } | null;

        if (!active) return;
        const fetched = body?.ok && Array.isArray(body.data?.hotels) ? body.data.hotels : [];
        if (fetched.length > 0) {
          const mapped: FallbackHotelOption[] = fetched.map((h) => ({
            id: h.id,
            code: h.code,
            name: h.name,
            totalFloors: h.totalFloors ?? null,
          }));
          setHotels(mapped);
          const savedKey = loadSelectedHotelKey();
          const matched =
            mapped.find((h) => (h.id ?? h.code) === savedKey || h.code === savedKey) ??
            mapped[0];
          setSelectedHotelKey(matched.id ?? matched.code);
        }
      } catch {
        // Fall back to FALLBACK_HOTELS
      } finally {
        if (active) setHotelsLoading(false);
      }
    }
    void loadHotels();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function loadDbRooms() {
      try {
        const [roomsRes, catalogRes] = await Promise.all([
          fetch("/api/rooms", { credentials: "same-origin", cache: "no-store" }),
          fetch("/api/room-assets-amenities", { credentials: "same-origin", cache: "no-store" }),
        ]);

        const roomsBody = (await roomsRes.json().catch(() => null)) as {
          ok?: boolean;
          data?: {
            rooms?: Array<{
              id: string;
              hotelId: string;
              hotelCode: string;
              hotelName: string;
              categoryName: string;
              roomNumber: string;
              floor: string;
              location: string | null;
              description: string | null;
              status: string;
              amenitiesSummary?: string[];
              activeBlocks?: Array<{
                id: string;
                reason: string;
                startDate: string;
                endDate: string;
                remarks?: string | null;
                createdAt?: string;
                createdByName?: string | null;
              }>;
            }>;
          };
        } | null;

        const catalogBody = (await catalogRes.json().catch(() => null)) as {
          ok?: boolean;
          data?: {
            items?: Array<
              AssignedRoomAssetAmenity & {
                hotelId?: string | null;
                roomCategories?: string[];
                isActive?: boolean;
              }
            >;
          };
        } | null;

        if (!active || !roomsBody?.ok || !Array.isArray(roomsBody.data?.rooms)) return;

        const activeCatalog =
          catalogBody?.ok && Array.isArray(catalogBody.data?.items)
            ? catalogBody.data.items.filter((item) => item.isActive !== false)
            : [];

        const normalizeStatus = (raw: string): RoomStatus => {
          const lower = raw.toLowerCase();
          if (lower === "reserved") return "Reserved";
          if (lower === "occupied") return "Occupied";
          if (lower === "cleaning") return "Cleaning";
          if (lower === "maintenance") return "Maintenance";
          return "Available";
        };

        const mappedDbRooms: RoomRecord[] = roomsBody.data.rooms.map((r) => {
          const status = normalizeStatus(r.status);
          const categoryKey = r.categoryName.trim().toLowerCase();
          const matchedCatalog: AssignedRoomAssetAmenity[] = activeCatalog
            .filter(
              (item) =>
                (!item.hotelId || item.hotelId === r.hotelId) &&
                Array.isArray(item.roomCategories) &&
                item.roomCategories.some((c) => c.trim().toLowerCase() === categoryKey),
            )
            .map(({ id, name, kind, itemTypeLabel, replacementCost }) => ({
              id,
              name,
              kind,
              itemTypeLabel,
              replacementCost: replacementCost ?? null,
            }));

          const assignedAssetsAmenities: AssignedRoomAssetAmenity[] =
            matchedCatalog.length > 0
              ? matchedCatalog
              : (Array.isArray(r.amenitiesSummary) ? r.amenitiesSummary : []).map((name, idx) => ({
                  id: `${r.id}-summary-${idx}`,
                  name,
                  kind: "Item",
                  itemTypeLabel: "Category Item",
                  replacementCost: null,
                }));

          return {
            id: r.id,
            hotelId: r.hotelId,
            hotelCode: r.hotelCode,
            hotelName: r.hotelName,
            roomNumber: r.roomNumber,
            category: r.categoryName,
            floor: r.floor,
            location: r.location ?? "Main Wing",
            description: r.description ?? "",
            status,
            housekeepingStatus: defaultHousekeepingStatus(status),
            assignedAssetsAmenities,
            blocks: Array.isArray(r.activeBlocks)
              ? r.activeBlocks.map((b) => ({
                  id: b.id,
                  reason: (b.reason as RoomBlockReason) ?? "Maintenance",
                  startDate: b.startDate,
                  endDate: b.endDate,
                  remarks: b.remarks ?? "",
                  createdAt: b.createdAt ?? "",
                  createdBy: b.createdByName ?? "Admin",
                  status: "Active" as const,
                }))
              : [],
            statusHistory: [],
          };
        });

        setRooms(mappedDbRooms);
        saveRoomInventory(mappedDbRooms);
      } catch {
        // Keep fallback localStorage rooms on error
      }
    }
    void loadDbRooms();
    return () => {
      active = false;
    };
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
        setBlockModalRoomId(null);
        setReleaseTarget(null);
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

  const selectedHotel = useMemo(
    () =>
      hotels.find((h) => (h.id ?? h.code) === selectedHotelKey || h.code === selectedHotelKey) ??
      hotels[0],
    [hotels, selectedHotelKey],
  );

  const hotelRooms = useMemo(() => {
    if (!selectedHotel) return [];
    const primaryHotel = hotels[0];
    const isPrimarySelected =
      primaryHotel &&
      (selectedHotel.id ?? selectedHotel.code) === (primaryHotel.id ?? primaryHotel.code);

    return rooms.filter((room) => {
      const hasHotelBinding = Boolean(room.hotelId || room.hotelCode || room.hotelName);
      if (!hasHotelBinding) {
        return Boolean(isPrimarySelected);
      }
      if (selectedHotel.id && room.hotelId) {
        return room.hotelId === selectedHotel.id;
      }
      if (room.hotelCode) {
        return room.hotelCode.toLowerCase() === selectedHotel.code.toLowerCase();
      }
      if (room.hotelName) {
        return room.hotelName.toLowerCase() === selectedHotel.name.toLowerCase();
      }
      return false;
    });
  }, [rooms, hotels, selectedHotel]);

  const categoryOptions = useMemo(() => {
    const dynamic = hotelRooms.map((r) => r.category).filter(Boolean);
    return Array.from(new Set([...ROOM_CATEGORIES, ...dynamic]));
  }, [hotelRooms]);

  const floorOptions = useMemo(
    () => buildFloorOptions(selectedHotel?.totalFloors),
    [selectedHotel?.totalFloors],
  );

  const filteredRooms = useMemo(
    () =>
      filterRooms(hotelRooms, {
        search: searchQuery,
        category: categoryFilter,
        floor: floorFilter,
        status: statusFilter,
      }),
    [hotelRooms, searchQuery, categoryFilter, floorFilter, statusFilter],
  );

  const totalPages = Math.max(1, Math.ceil(filteredRooms.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRooms = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRooms.slice(start, start + pageSize);
  }, [filteredRooms, safePage, pageSize]);

  const hasActiveFilter =
    searchQuery.trim() !== "" ||
    categoryFilter !== "all" ||
    floorFilter !== "all" ||
    statusFilter !== "all";

  const detailsRoom = useMemo(
    () => (detailsRoomId ? rooms.find((r) => r.id === detailsRoomId) ?? null : null),
    [rooms, detailsRoomId],
  );

  const blockModalRoom = useMemo(
    () => (blockModalRoomId ? rooms.find((r) => r.id === blockModalRoomId) ?? null : null),
    [rooms, blockModalRoomId],
  );

  function toggleNavGroup(key: NavGroupKey) {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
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

  function resetFilters() {
    setSearchQuery("");
    setCategoryFilter("all");
    setFloorFilter("all");
    setStatusFilter("all");
    setPage(1);
  }

  function openDetailsModal(room: RoomRecord) {
    setDetailsRoomId(room.id);
    setQuickStatusTarget(room.status);
    setQuickStatusReason("");
  }

  function openBlockModal(room: RoomRecord) {
    const today = todayIsoDate();
    setBlockModalRoomId(room.id);
    setBlockForm({
      reason: "Maintenance",
      startDate: today,
      endDate: addDaysIsoDate(today, 2),
      remarks: "",
    });
    setBlockFormErrors({});
  }

  function handleQuickStatusUpdate(room: RoomRecord) {
    if (quickStatusTarget === room.status) return;
    if (!isValidStatusTransition(room.status, quickStatusTarget)) {
      showToast(
        `Invalid transition from ${room.status} to ${quickStatusTarget}.`,
        true,
      );
      return;
    }
    const nowTs = formatTimestampNow();
    updateRooms((prev) =>
      prev.map((r) => {
        if (r.id !== room.id) return r;
        return {
          ...r,
          status: quickStatusTarget,
          statusHistory: [
            {
              id: `hist-${Date.now()}`,
              previousStatus: r.status,
              newStatus: quickStatusTarget,
              reason:
                quickStatusReason.trim() ||
                `Status changed from ${r.status} to ${quickStatusTarget}`,
              changedBy: actorName,
              changedAt: nowTs,
            },
            ...r.statusHistory,
          ],
        };
      }),
    );
    setQuickStatusReason("");
    showToast(`Room ${room.roomNumber} marked as ${quickStatusTarget}.`);
  }

  function handleBlockFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!blockModalRoom) return;

    const errors = validateRoomBlockForm(blockForm);
    setBlockFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const nowTs = formatTimestampNow();
    const newBlock: RoomBlockRecord = {
      id: `blk-${Date.now()}`,
      reason: blockForm.reason,
      startDate: blockForm.startDate,
      endDate: blockForm.endDate,
      remarks: blockForm.remarks.trim(),
      status: "Active",
      createdAt: nowTs,
    };

    const shouldSetMaintenance =
      blockForm.reason === "Maintenance" || blockForm.reason === "Renovation";

    updateRooms((prev) =>
      prev.map((r) => {
        if (r.id !== blockModalRoom.id) return r;
        const nextStatus: RoomStatus =
          shouldSetMaintenance && isValidStatusTransition(r.status, "Maintenance")
            ? "Maintenance"
            : r.status;
        const statusChanged = nextStatus !== r.status;
        const historyEntry = {
          id: `hist-${Date.now()}`,
          previousStatus: statusChanged ? r.status : r.status,
          newStatus: nextStatus,
          reason: `Room blocked (${blockForm.reason}: ${blockForm.startDate} to ${blockForm.endDate})${
            blockForm.remarks.trim() ? ` — ${blockForm.remarks.trim()}` : ""
          }`,
          changedBy: actorName,
          changedAt: nowTs,
        };
        return {
          ...r,
          status: nextStatus,
          blocks: [newBlock, ...r.blocks],
          statusHistory: [historyEntry, ...r.statusHistory],
        };
      }),
    );

    setBlockModalRoomId(null);
    showToast(`Room ${blockModalRoom.roomNumber} blocked (${blockForm.reason}).`);
  }

  function handleConfirmReleaseBlock() {
    if (!releaseTarget) return;
    const { roomId, block } = releaseTarget;
    const targetRoom = rooms.find((r) => r.id === roomId);
    if (!targetRoom) return;

    const nowTs = formatTimestampNow();
    const trimmedRemarks = releaseRemarks.trim();

    updateRooms((prev) =>
      prev.map((r) => {
        if (r.id !== roomId) return r;
        const updatedBlocks = r.blocks.map((b) =>
          b.id === block.id
            ? {
                ...b,
                status: "Released" as const,
                releasedAt: nowTs,
                releaseRemarks: trimmedRemarks || undefined,
              }
            : b,
        );
        const remainingActive = updatedBlocks.filter((b) => b.status === "Active");
        const nextStatus: RoomStatus =
          r.status === "Maintenance" && remainingActive.length === 0
            ? "Available"
            : r.status;

        return {
          ...r,
          status: nextStatus,
          blocks: updatedBlocks,
          statusHistory: [
            {
              id: `hist-${Date.now()}`,
              previousStatus: r.status,
              newStatus: nextStatus,
              reason: `Room block released (${block.reason})${
                trimmedRemarks ? ` — ${trimmedRemarks}` : ""
              }`,
              changedBy: actorName,
              changedAt: nowTs,
            },
            ...r.statusHistory,
          ],
        };
      }),
    );

    setReleaseTarget(null);
    setReleaseRemarks("");
    showToast(`Block released for Room ${targetRoom.roomNumber}.`);
  }

  return (
    <div className="min-h-screen flex bg-surface overflow-x-clip">
      

      {/* Fixed Left Sidebar (260px) — preserves original VCONVENTION Stitch layout */}
      <AdminSidebar activeHref="/dashboard/room-inventory" companyName={companyName} logoUrl={logoUrl} mobileOpen={mobileSidebarOpen} onMobileClose={() => setMobileSidebarOpen(false)} />

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Minimal Top Navigation Bar — preserves original Stitch header */}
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
                <span aria-hidden="true" className="absolute top-1.5 right-1.5 inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-primary text-on-primary font-supporting text-[10px] font-medium leading-none">
                  4
                </span>
              </button>
              {notifOpen ? (
                <div className="absolute right-0 mt-gutter-sm w-80 bg-surface-card border border-border rounded-card shadow-sm z-30 overflow-hidden">
                  <div className="px-gutter-lg py-gutter-md border-b border-border flex items-center justify-between">
                    <span className="font-body text-card-title text-on-surface">Notifications</span>
                    <span className="font-supporting text-supporting-sm text-primary">4 unread</span>
                  </div>
                  <div className="px-gutter-lg py-gutter-md font-supporting text-supporting-sm text-on-surface-muted">
                    Room inventory alerts and housekeeping updates appear here.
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
                  <a
                    href="#edit-profile"
                    onClick={(e) => {
                      e.preventDefault();
                      setProfileOpen(false);
                    }}
                    className="flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm text-on-surface hover:bg-surface-muted"
                  >
                    <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="18" cy="15" r="3" />
                      <circle cx="9" cy="7" r="4" />
                      <path d="M10 15H6a4 4 0 0 0-4 4v2" />
                    </svg>
                    <span className="font-body text-body-md">Edit Profile</span>
                  </a>
                  <div className="my-gutter-xs border-t border-border" />
                  <a
                    href="#logout"
                    onClick={handleLogout}
                    className="flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm text-on-error-container hover:bg-error-container"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                      <polyline points="16 17 21 12 16 7" />
                      <line x1="21" x2="9" y1="12" y2="12" />
                    </svg>
                    <span className="font-body text-body-md">Logout</span>
                  </a>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl">
          {/* Page Header */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs min-w-0">
              <h1 data-design-text-token="page-title" className="font-title text-page-title text-on-surface">
                Room Inventory
              </h1>
              <p data-design-text-token="body-md" className="font-body text-body-md text-on-surface-muted">
                Master list of all {hotelRooms.length} physical rooms at{" "}
                {selectedHotel?.name ?? "V Convention"} by floor, category, and operational state.
              </p>
            </div>
            <div className="flex items-center gap-gutter-md shrink-0">
              <AlignedSelect
                ariaLabel="Select Hotel"
                disabled={hotelsLoading}
                value={selectedHotel ? selectedHotel.id ?? selectedHotel.code : ""}
                onChange={(nextKey) => {
                  setSelectedHotelKey(nextKey);
                  setFloorFilter("all");
                  setPage(1);
                  saveSelectedHotelKey(nextKey);
                }}
                selectClassName="max-w-[260px] truncate"
              >
                {hotels.map((hotel) => (
                  <option key={hotel.id ?? hotel.code} value={hotel.id ?? hotel.code}>
                    {hotel.name} ({hotel.code})
                  </option>
                ))}
              </AlignedSelect>

              <Link
                href={
                  selectedHotel
                    ? `/dashboard/add-room?${new URLSearchParams(
                        selectedHotel.id
                          ? { hotelId: selectedHotel.id, hotelCode: selectedHotel.code }
                          : { hotelCode: selectedHotel.code },
                      ).toString()}`
                    : "/dashboard/add-room"
                }
                prefetch={false}
                className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover transition-colors duration-state-change whitespace-nowrap shrink-0"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14" />
                  <path d="M12 5v14" />
                </svg>
                <span data-design-text-token="label-md" className="font-label text-label-md">
                  Add Room
                </span>
              </Link>
            </div>
          </div>

          {/* Room Inventory Table Card */}
          <section
            aria-label="Room Inventory List"
            className="bg-surface-card border border-border rounded-card overflow-hidden"
          >
            {/* Search & Filter Toolbar */}
            <div className="p-gutter-xl border-b border-border flex flex-wrap items-center justify-between gap-gutter-md">
              <div className="relative">
                <svg
                  className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search room number..."
                  aria-label="Search rooms"
                  className="h-10 pl-9 pr-gutter-md w-56 rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="flex flex-wrap items-center gap-gutter-md">
                <AlignedSelect
                  ariaLabel="Filter by Category"
                  value={categoryFilter}
                  onChange={(val) => {
                    setCategoryFilter(val);
                    setPage(1);
                  }}
                >
                  <option value="all">All Categories</option>
                  {categoryOptions.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </AlignedSelect>

                <AlignedSelect
                  ariaLabel="Filter by Floor"
                  value={floorFilter}
                  onChange={(val) => {
                    setFloorFilter(val);
                    setPage(1);
                  }}
                >
                  <option value="all">All Floors</option>
                  {floorOptions.map((fl) => (
                    <option key={fl} value={fl}>
                      {fl}
                    </option>
                  ))}
                </AlignedSelect>

                <AlignedSelect
                  ariaLabel="Filter by Status"
                  value={statusFilter}
                  onChange={(val) => {
                    setStatusFilter(val);
                    setPage(1);
                  }}
                >
                  <option value="all">All Statuses</option>
                  {ROOM_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </AlignedSelect>

                {hasActiveFilter ? (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="h-10 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface-muted hover:text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm"
                  >
                    Reset
                  </button>
                ) : null}
              </div>
            </div>

            {/* Room Listing Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface border-b border-border">
                  <tr>
                    <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                      S.No.
                    </th>
                    <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                      Room Number
                    </th>
                    <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                      Room Category
                    </th>
                    <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                      Floor
                    </th>
                    <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                      Location
                    </th>
                    <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                      Housekeeping Status
                    </th>
                    <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                      Operational Status
                    </th>
                    <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap text-right">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paginatedRooms.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="py-10 px-gutter-lg text-center font-body text-body-md text-on-surface-muted"
                      >
                        No rooms match your current search or filter criteria.
                      </td>
                    </tr>
                  ) : (
                    paginatedRooms.map((room, index) => {
                      const serialNumber = (safePage - 1) * pageSize + index + 1;
                      const activeBlocks = getActiveBlocks(room);
                      const firstActiveBlock = activeBlocks[0] ?? null;
                      const housekeepingStatus =
                        room.housekeepingStatus ?? defaultHousekeepingStatus(room.status);

                      return (
                        <tr key={room.id} className="hover:bg-surface">
                          <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                            {serialNumber}
                          </td>
                          <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openDetailsModal(room)}
                              className="font-label text-label-md text-primary hover:underline tabular-nums"
                            >
                              {room.roomNumber}
                            </button>
                          </td>
                          <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                            {room.category}
                          </td>
                          <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                            {room.floor}
                          </td>
                          <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                            {room.location || "—"}
                          </td>
                          <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-full font-supporting text-supporting-sm ${getHousekeepingBadgeClasses(
                                housekeepingStatus,
                              )}`}
                            >
                              {housekeepingStatus}
                            </span>
                          </td>
                          <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                            <div className="inline-flex items-center gap-gutter-sm">
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-full font-supporting text-supporting-sm ${getStatusBadgeClasses(
                                  room.status,
                                )}`}
                              >
                                {room.status}
                              </span>
                              {activeBlocks.length > 0 ? (
                                <span
                                  title={`${firstActiveBlock?.reason}: ${firstActiveBlock?.startDate} to ${firstActiveBlock?.endDate}`}
                                  className="inline-flex items-center px-2 py-0.5 rounded-full bg-surface-muted text-on-surface-muted border border-border font-supporting text-supporting-sm"
                                >
                                  Blocked
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="py-gutter-md px-gutter-lg text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-gutter-xs">
                              <button
                                type="button"
                                onClick={() => openDetailsModal(room)}
                                className="inline-flex items-center h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm"
                              >
                                View
                              </button>
                              <PermissionGate permission="rooms.update" hotelId={room.hotelId}>
                                <Link
                                  href={`/dashboard/edit-room?id=${encodeURIComponent(room.id)}`}
                                  prefetch={false}
                                  className="inline-flex items-center h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm"
                                >
                                  Edit
                                </Link>
                              </PermissionGate>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <Pagination
              page={safePage}
              pageSize={pageSize}
              totalItems={filteredRooms.length}
              onPageChange={setPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              }}
              itemLabel="rooms"
            />
          </section>
        </main>
      </div>

      {/* Room Details Modal */}
      {detailsRoom ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="details-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-gutter-lg"
          onClick={() => setDetailsRoomId(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-surface-card border border-border rounded-card shadow-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-gutter-xl py-gutter-lg border-b border-border flex items-center justify-between shrink-0">
              <div className="flex items-center gap-gutter-md">
                <h2 id="details-modal-title" className="font-section text-section-heading text-on-surface tabular-nums">
                  Room {detailsRoom.roomNumber}
                </h2>
                <span
                  className={`inline-flex items-center px-2.5 py-1 rounded-full font-supporting text-supporting-sm ${getStatusBadgeClasses(
                    detailsRoom.status,
                  )}`}
                >
                  {detailsRoom.status}
                </span>
              </div>
              <button
                type="button"
                aria-label="Close room details"
                onClick={() => setDetailsRoomId(null)}
                className="w-8 h-8 inline-flex items-center justify-center rounded-control text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>

            <div className="p-gutter-xl overflow-y-auto flex flex-col gap-gutter-xl">
              {/* Room Information Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-lg p-gutter-lg rounded-control bg-surface border border-border">
                <div>
                  <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                    Category
                  </span>
                  <span className="font-label text-label-md text-on-surface mt-0.5 block">
                    {detailsRoom.category}
                  </span>
                </div>
                <div>
                  <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                    Floor
                  </span>
                  <span className="font-label text-label-md text-on-surface mt-0.5 block">
                    {detailsRoom.floor}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                    Location
                  </span>
                  <span className="font-label text-label-md text-on-surface mt-0.5 block">
                    {detailsRoom.location || "—"}
                  </span>
                </div>
              </div>

              {/* Description */}
              <div>
                <h3 className="font-label text-label-md text-on-surface mb-1">Description</h3>
                <p className="font-body text-body-md text-on-surface-muted">
                  {detailsRoom.description || "No description provided."}
                </p>
              </div>

              {/* Assigned Assets & Amenities */}
              <div>
                <h3 className="font-label text-label-md text-on-surface mb-2">
                  Assigned Assets &amp; Amenities
                </h3>
                {!detailsRoom.assignedAssetsAmenities ||
                detailsRoom.assignedAssetsAmenities.length === 0 ? (
                  <p className="font-body text-body-md text-on-surface-muted">
                    No assets or amenities assigned to this category.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {detailsRoom.assignedAssetsAmenities.map((item) => (
                      <span
                        key={item.id}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-xs text-on-surface"
                      >
                        <span className="font-medium">{item.name}</span>
                        <span className="text-on-surface-muted">({item.kind})</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Quick Status Transition */}
              <div className="p-gutter-lg rounded-control bg-surface border border-border flex flex-col gap-gutter-md">
                <h3 className="font-label text-label-md text-on-surface">Update Room Status</h3>
                <div className="flex flex-wrap items-center gap-gutter-md">
                  <AlignedSelect
                    ariaLabel="New room status"
                    value={quickStatusTarget}
                    onChange={(val) => setQuickStatusTarget(val as RoomStatus)}
                  >
                    {getAllowedTargetStatuses(detailsRoom.status).map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </AlignedSelect>
                  <input
                    type="text"
                    value={quickStatusReason}
                    onChange={(e) => setQuickStatusReason(e.target.value)}
                    placeholder="Reason / remarks (optional)"
                    className="flex-1 min-w-[180px] h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    disabled={quickStatusTarget === detailsRoom.status}
                    onClick={() => handleQuickStatusUpdate(detailsRoom)}
                    className="h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed font-label text-label-md"
                  >
                    Apply Status
                  </button>
                </div>
              </div>

              {/* Maintenance / Blocking Information */}
              <div className="flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between">
                  <h3 className="font-label text-label-md text-on-surface">
                    Maintenance &amp; Room Blocks
                  </h3>
                  <button
                    type="button"
                    onClick={() => openBlockModal(detailsRoom)}
                    className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-error-container hover:bg-error-container font-supporting text-supporting-sm"
                  >
                    + Block Room
                  </button>
                </div>

                {detailsRoom.blocks.length === 0 ? (
                  <p className="font-supporting text-supporting-sm text-on-surface-muted p-gutter-md rounded-control bg-surface border border-border">
                    No active or historical blocks for this room.
                  </p>
                ) : (
                  <div className="flex flex-col gap-gutter-sm">
                    {detailsRoom.blocks.map((blk) => (
                      <div
                        key={blk.id}
                        className="p-gutter-md rounded-control border border-border bg-surface-card flex flex-wrap items-start justify-between gap-gutter-md"
                      >
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-gutter-sm">
                            <span className="font-label text-label-md text-on-surface">
                              {blk.reason}
                            </span>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full font-supporting text-supporting-sm ${
                                blk.status === "Active"
                                  ? "bg-error-container text-on-error-container"
                                  : "bg-surface-muted text-on-surface-muted"
                              }`}
                            >
                              {blk.status}
                            </span>
                          </div>
                          <span className="font-supporting text-supporting-sm text-on-surface-muted tabular-nums">
                            {blk.startDate} to {blk.endDate}
                          </span>
                          {blk.remarks ? (
                            <span className="font-supporting text-supporting-sm text-on-surface">
                              {blk.remarks}
                            </span>
                          ) : null}
                          {blk.releasedAt ? (
                            <span className="font-supporting text-supporting-sm text-on-surface-muted">
                              Released {blk.releasedAt}
                              {blk.releaseRemarks ? ` • ${blk.releaseRemarks}` : ""}
                            </span>
                          ) : null}
                        </div>

                        {blk.status === "Active" ? (
                          <button
                            type="button"
                            onClick={() => {
                              setReleaseTarget({ roomId: detailsRoom.id, block: blk });
                              setReleaseRemarks("");
                            }}
                            className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-success-container hover:bg-success-container font-supporting text-supporting-sm"
                          >
                            Release Block
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Status History */}
              <div className="flex flex-col gap-gutter-md">
                <h3 className="font-label text-label-md text-on-surface">Status History</h3>
                <div className="flex flex-col divide-y divide-border border border-border rounded-control overflow-hidden">
                  {detailsRoom.statusHistory.map((entry) => (
                    <div
                      key={entry.id}
                      className="p-gutter-md bg-surface-card flex flex-wrap items-start justify-between gap-gutter-sm"
                    >
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-gutter-sm font-label text-label-md text-on-surface">
                          {entry.previousStatus ? (
                            <>
                              <span className="text-on-surface-muted">{entry.previousStatus}</span>
                              <span className="text-on-surface-muted">→</span>
                            </>
                          ) : null}
                          <span>{entry.newStatus}</span>
                        </div>
                        <span className="font-supporting text-supporting-sm text-on-surface-muted">
                          {entry.reason}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="font-supporting text-supporting-sm text-on-surface block">
                          {entry.changedBy}
                        </span>
                        <span className="font-supporting text-supporting-sm text-on-surface-muted tabular-nums">
                          {entry.changedAt}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-gutter-xl py-gutter-md border-t border-border flex items-center justify-end gap-gutter-md shrink-0">
              <PermissionGate permission="rooms.update" hotelId={detailsRoom.hotelId}>
                <Link
                  href={`/dashboard/edit-room?id=${encodeURIComponent(detailsRoom.id)}`}
                  prefetch={false}
                  className="inline-flex items-center justify-center h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
                >
                  Edit Room
                </Link>
              </PermissionGate>
              <button
                type="button"
                onClick={() => setDetailsRoomId(null)}
                className="h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Block Room Modal */}
      {blockModalRoom ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="block-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-gutter-lg"
          onClick={() => setBlockModalRoomId(null)}
        >
          <div
            className="w-full max-w-lg bg-surface-card border border-border rounded-card shadow-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-gutter-xl py-gutter-lg border-b border-border flex items-center justify-between">
              <div>
                <h2 id="block-modal-title" className="font-section text-section-heading text-on-surface">
                  Block Room {blockModalRoom.roomNumber}
                </h2>
                <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                  Temporarily hold or take this room out of service for maintenance or events.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close block modal"
                onClick={() => setBlockModalRoomId(null)}
                className="w-8 h-8 inline-flex items-center justify-center rounded-control text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleBlockFormSubmit} noValidate className="p-gutter-xl flex flex-col gap-gutter-lg">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="block-reason" className="font-label text-label-md text-on-surface">
                  Blocking Reason <span className="text-error">*</span>
                </label>
                <AlignedSelect
                  id="block-reason"
                  value={blockForm.reason}
                  onChange={(val) =>
                    setBlockForm((f) => ({
                      ...f,
                      reason: val as RoomBlockFormValues["reason"],
                    }))
                  }
                  wrapperClassName="relative flex w-full items-center"
                  selectClassName="w-full"
                >
                  {ROOM_BLOCK_REASONS.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
                </AlignedSelect>
                {blockFormErrors.reason ? (
                  <span className="font-supporting text-supporting-sm text-error">
                    {blockFormErrors.reason}
                  </span>
                ) : null}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-lg">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="block-start" className="font-label text-label-md text-on-surface">
                    Start Date <span className="text-error">*</span>
                  </label>
                  <input
                    id="block-start"
                    type="date"
                    value={blockForm.startDate}
                    onChange={(e) =>
                      setBlockForm((f) => ({ ...f, startDate: e.target.value }))
                    }
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                  {blockFormErrors.startDate ? (
                    <span className="font-supporting text-supporting-sm text-error">
                      {blockFormErrors.startDate}
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="block-end" className="font-label text-label-md text-on-surface">
                    End Date <span className="text-error">*</span>
                  </label>
                  <input
                    id="block-end"
                    type="date"
                    value={blockForm.endDate}
                    onChange={(e) =>
                      setBlockForm((f) => ({ ...f, endDate: e.target.value }))
                    }
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                  {blockFormErrors.endDate ? (
                    <span className="font-supporting text-supporting-sm text-error">
                      {blockFormErrors.endDate}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="block-remarks" className="font-label text-label-md text-on-surface">
                  Remarks
                </label>
                <textarea
                  id="block-remarks"
                  rows={3}
                  value={blockForm.remarks}
                  onChange={(e) =>
                    setBlockForm((f) => ({ ...f, remarks: e.target.value }))
                  }
                  placeholder="Add maintenance work order, VIP note, or event details..."
                  className="p-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="pt-gutter-md border-t border-border flex items-center justify-end gap-gutter-md">
                <button
                  type="button"
                  onClick={() => setBlockModalRoomId(null)}
                  className="h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
                >
                  Confirm Block
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Release Room Block Modal */}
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
                Release Room Block
              </h2>
              <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                Release the active {releaseTarget.block.reason} block ({releaseTarget.block.startDate} to{" "}
                {releaseTarget.block.endDate}).
              </p>
            </div>

            <div className="p-gutter-xl flex flex-col gap-gutter-lg">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="release-remarks" className="font-label text-label-md text-on-surface">
                  Release Remarks (Optional)
                </label>
                <input
                  id="release-remarks"
                  type="text"
                  value={releaseRemarks}
                  onChange={(e) => setReleaseRemarks(e.target.value)}
                  placeholder="e.g. AC servicing completed and inspected"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="pt-gutter-md border-t border-border flex items-center justify-end gap-gutter-md">
                <button
                  type="button"
                  onClick={() => setReleaseTarget(null)}
                  className="h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReleaseBlock}
                  className="h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
                >
                  Release Block
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Toast Notification */}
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
