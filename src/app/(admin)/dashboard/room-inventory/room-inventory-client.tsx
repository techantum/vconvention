"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { Toast } from "@/components/ui/toast";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { setRouteState } from "@/lib/navigation/clean-route-state";
import {
  FALLBACK_HOTELS,
  INITIAL_ROOM_INVENTORY,
  ROOM_BLOCK_REASONS,
  ROOM_STATUSES,
  addDaysIsoDate,
  buildFloorOptions,
  loadHotelGroundFloor,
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
  const [selectedHotelKey, setSelectedHotelKey] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [floorFilter, setFloorFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  // Toast feedback
  const [toast, setToast] = useState<{ message: string; isError?: boolean } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
          if (savedKey === "all" || !savedKey) {
            setSelectedHotelKey("all");
          } else {
            const matched =
              mapped.find((h) => (h.id ?? h.code) === savedKey || h.code === savedKey) ??
              mapped[0];
            setSelectedHotelKey(matched.id ?? matched.code);
          }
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
        setReleaseTarget(null);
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
      selectedHotelKey === "all"
        ? null
        : (hotels.find((h) => (h.id ?? h.code) === selectedHotelKey || h.code === selectedHotelKey) ??
          hotels[0]),
    [hotels, selectedHotelKey],
  );

  const hotelRooms = useMemo(() => {
    if (selectedHotelKey === "all" || !selectedHotel) return rooms;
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
    const unique = Array.from(
      new Set(hotelRooms.map((r) => r.category.trim()).filter(Boolean)),
    );
    return unique.sort((a, b) => a.localeCompare(b));
  }, [hotelRooms]);

  const floorOptions = useMemo(
    () =>
      buildFloorOptions(
        selectedHotel?.totalFloors,
        loadHotelGroundFloor(selectedHotel?.id, selectedHotel?.code),
      ),
    [selectedHotel?.totalFloors, selectedHotel?.id, selectedHotel?.code],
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
    selectedHotelKey !== "all" ||
    searchQuery.trim() !== "" ||
    categoryFilter !== "all" ||
    floorFilter !== "all" ||
    statusFilter !== "all";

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
    setSelectedHotelKey("all");
    saveSelectedHotelKey("all");
    setSearchQuery("");
    setCategoryFilter("all");
    setFloorFilter("all");
    setStatusFilter("all");
    setPage(1);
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
    <>
        {/* Main Content */}
        <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl">
          {/* Page Header */}
          <div className="sticky top-16 z-10 -mx-gutter-xl -mt-gutter-xl flex flex-col md:flex-row md:items-center md:justify-between gap-gutter-lg border-b border-border bg-surface/95 px-gutter-xl py-gutter-md backdrop-blur-sm">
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
              <Select
                aria-label="Select Hotel"
                disabled={hotelsLoading}
                value={selectedHotel ? selectedHotel.id ?? selectedHotel.code : ""}
                onChange={(e) => {
                  const nextKey = e.target.value;
                  setSelectedHotelKey(nextKey);
                  setCategoryFilter("all");
                  setFloorFilter("all");
                  setPage(1);
                  saveSelectedHotelKey(nextKey);
                }}
                className="w-full sm:w-auto max-w-[260px] truncate"
              >
                {hotels.map((hotel) => (
                  <option key={hotel.id ?? hotel.code} value={hotel.id ?? hotel.code}>
                    {hotel.name} ({hotel.code})
                  </option>
                ))}
              </Select>

              <PermissionGate permission={["room_inventory.create", "rooms.create"]}>
                <Button
                  variant="primary"
                  href={
                    selectedHotel
                      ? `/dashboard/add-room?${new URLSearchParams(
                          selectedHotel.id
                            ? { hotelId: selectedHotel.id, hotelCode: selectedHotel.code }
                            : { hotelCode: selectedHotel.code },
                        ).toString()}`
                      : "/dashboard/add-room"
                  }
                >
                  <svg className="w-4 h-4 group-hover:rotate-90" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12h14" />
                    <path d="M12 5v14" />
                  </svg>
                  <span data-design-text-token="label-md" className="font-label text-label-md">
                    Add Room
                  </span>
                </Button>
              </PermissionGate>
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
                <Select
                  aria-label="Filter by Organisation"
                  value={selectedHotelKey}
                  onChange={(e) => {
                    const nextKey = e.target.value;
                    setSelectedHotelKey(nextKey);
                    saveSelectedHotelKey(nextKey);
                    setCategoryFilter("all");
                    setFloorFilter("all");
                    setPage(1);
                  }}
                  className="w-full sm:w-auto"
                >
                  <option value="all">All Organisations</option>
                  {hotels.map((hotel) => (
                    <option key={hotel.id ?? hotel.code} value={hotel.id ?? hotel.code}>
                      {hotel.name}
                    </option>
                  ))}
                </Select>

                <Select
                  aria-label="Filter by Category"
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full sm:w-auto"
                >
                  <option value="all">All Categories</option>
                  {categoryOptions.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </Select>

                <Select
                  aria-label="Filter by Floor"
                  value={floorFilter}
                  onChange={(e) => {
                    setFloorFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full sm:w-auto"
                >
                  <option value="all">All Floors</option>
                  {floorOptions.map((fl) => (
                    <option key={fl} value={fl}>
                      {fl}
                    </option>
                  ))}
                </Select>

                <Select
                  aria-label="Filter by Status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full sm:w-auto"
                >
                  <option value="all">All Statuses</option>
                  {ROOM_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </Select>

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
                      Housekeeping Status
                    </th>
                    <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                      Operational Status
                    </th>
                    <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap text-center">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paginatedRooms.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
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
                            <Link
                              href="/dashboard/room-inventory/details"
                              onClick={() => setRouteState("room-inventory-details", { id: room.id })}
                              className="font-label text-label-md text-primary hover:underline tabular-nums"
                            >
                              {room.roomNumber}
                            </Link>
                          </td>
                          <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                            {room.category}
                          </td>
                          <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                            {room.floor}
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
                              <Button
                                variant="secondary"
                                size="sm"
                                href="/dashboard/room-inventory/details"
                                onClick={() => setRouteState("room-inventory-details", { id: room.id })}
                              >
                                View
                              </Button>
                              <PermissionGate permission="rooms.update" hotelId={room.hotelId}>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  href={`/dashboard/edit-room?id=${encodeURIComponent(room.id)}`}
                                >
                                  Edit
                                </Button>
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
        <Toast
          message={toast.message}
          variant={toast.isError ? "error" : "success"}
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </>
  );
}
