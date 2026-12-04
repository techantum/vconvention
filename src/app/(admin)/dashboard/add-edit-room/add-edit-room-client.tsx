"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  FALLBACK_HOTELS,
  HOUSEKEEPING_STATUSES,
  ROOM_CATEGORIES,
  ROOM_STATUSES,
  buildFloorOptions,
  canChangeRoomCategory,
  defaultHousekeepingStatus,
  getAllowedTargetStatuses,
  loadRoomInventory,
  saveRoomInventory,
  saveSelectedHotelKey,
  setRoomInventoryFlashToast,
  validateRoomForm,
  type FallbackHotelOption,
  type HousekeepingStatus,
  type RoomCategory,
  type RoomFormValues,
  type RoomRecord,
  type RoomStatus,
} from "../room-inventory/room-inventory-data";

type AddEditRoomClientProps = {
  companyName: string;
  logoUrl: string | null;
  userName?: string | null;
  fixedMode?: "add" | "edit";
};

function formatTimestampNow(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

export function AddEditRoomClient({
  companyName,
  logoUrl,
  userName,
  fixedMode,
}: AddEditRoomClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryId = searchParams.get("id");
  const queryHotelId = searchParams.get("hotelId");
  const queryHotelCode = searchParams.get("hotelCode");
  const actorName = userName?.trim() || "Super Admin";
  const initials =
    actorName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "SA";

  const [logoError, setLogoError] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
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

  function toggleNavGroup(key: string) {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  }
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const [rooms, setRooms] = useState<RoomRecord[]>(() => loadRoomInventory());
  const [hotels, setHotels] = useState<FallbackHotelOption[]>([...FALLBACK_HOTELS]);
  const [hotelsLoading, setHotelsLoading] = useState(true);
  const [mode, setMode] = useState<"edit" | "add">(
    fixedMode ?? (queryId ? "edit" : "add"),
  );
  const [editingRoomId, setEditingRoomId] = useState<string | null>(
    fixedMode === "add" ? null : queryId,
  );

  const editingRoom = useMemo(() => {
    if (mode !== "edit") return null;
    if (editingRoomId) {
      return rooms.find((r) => r.id === editingRoomId) ?? null;
    }
    return rooms[0] ?? null;
  }, [mode, editingRoomId, rooms]);

  const [form, setForm] = useState<RoomFormValues>(() => {
    if (queryId) {
      const initialList = loadRoomInventory();
      const found = initialList.find((r) => r.id === queryId);
      if (found) {
        return {
          hotelId: found.hotelId,
          hotelCode: found.hotelCode ?? FALLBACK_HOTELS[0].code,
          hotelName: found.hotelName ?? FALLBACK_HOTELS[0].name,
          roomNumber: found.roomNumber,
          category: found.category,
          floor: found.floor,
          location: found.location,
          description: found.description,
          status: found.status,
          housekeepingStatus:
            found.housekeepingStatus ?? defaultHousekeepingStatus(found.status),
          statusReason: "",
        };
      }
    }
    return {
      hotelCode: FALLBACK_HOTELS[0].code,
      hotelName: FALLBACK_HOTELS[0].name,
      roomNumber: "",
      category: "Standard",
      floor: "1st Floor",
      location: "",
      description: "",
      status: "Available",
      housekeepingStatus: "Clean & Inspected",
      statusReason: "",
    };
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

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
          setForm((prev) => {
            const matched =
              (fixedMode === "add"
                ? mapped.find(
                    (h) =>
                      (queryHotelId && h.id === queryHotelId) ||
                      (queryHotelCode &&
                        h.code.toLowerCase() === queryHotelCode.toLowerCase()),
                  )
                : undefined) ??
              mapped.find(
                (h) =>
                  (prev.hotelId && h.id === prev.hotelId) ||
                  (prev.hotelCode && h.code === prev.hotelCode) ||
                  (prev.hotelName && h.name === prev.hotelName),
              ) ??
              mapped[0];
            const validFloors = buildFloorOptions(matched.totalFloors);
            const nextFloor = validFloors.includes(prev.floor)
              ? prev.floor
              : validFloors[0];
            return {
              ...prev,
              hotelId: matched.id,
              hotelCode: matched.code,
              hotelName: matched.name,
              floor: nextFloor,
            };
          });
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
  }, [queryHotelId, queryHotelCode, fixedMode]);

  useEffect(() => {
    const loaded = loadRoomInventory();
    setRooms(loaded);
    if (fixedMode === "add") {
      setMode("add");
      setEditingRoomId(null);
      return;
    }
    const target = queryId
      ? loaded.find((r) => r.id === queryId)
      : fixedMode === "edit"
        ? loaded[0]
        : undefined;
    if (target) {
      setMode("edit");
      setEditingRoomId(target.id);
      setForm({
        hotelCode: target.hotelCode ?? FALLBACK_HOTELS[0].code,
        hotelName: target.hotelName ?? FALLBACK_HOTELS[0].name,
        roomNumber: target.roomNumber,
        category: target.category,
        floor: target.floor,
        location: target.location,
        description: target.description,
        status: target.status,
        housekeepingStatus:
          target.housekeepingStatus ?? defaultHousekeepingStatus(target.status),
        statusReason: "",
      });
    }
  }, [queryId, fixedMode]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as Node | null;
      if (notifRef.current && target && !notifRef.current.contains(target)) setNotifOpen(false);
      if (profileRef.current && target && !profileRef.current.contains(target))
        setProfileOpen(false);
    }
    document.addEventListener("click", handleOutsideClick);
    return () => document.removeEventListener("click", handleOutsideClick);
  }, []);

  const selectedHotel = useMemo(
    () =>
      hotels.find(
        (h) =>
          (form.hotelId && h.id === form.hotelId) ||
          (form.hotelCode && h.code === form.hotelCode) ||
          (form.hotelName && h.name === form.hotelName),
      ) ?? hotels[0],
    [hotels, form.hotelId, form.hotelCode, form.hotelName],
  );

  const floorOptions = useMemo(
    () => buildFloorOptions(selectedHotel?.totalFloors),
    [selectedHotel?.totalFloors],
  );

  function handleSelectHotel(matched: FallbackHotelOption | undefined, fallback?: { code?: string; name?: string }) {
    const nextFloors = buildFloorOptions(matched?.totalFloors);
    setForm((f) => ({
      ...f,
      hotelId: matched?.id ?? f.hotelId,
      hotelCode: matched?.code ?? fallback?.code ?? f.hotelCode,
      hotelName: matched?.name ?? fallback?.name ?? f.hotelName,
      floor: nextFloors.includes(f.floor) ? f.floor : nextFloors[0],
    }));
  }

  const allowedStatuses =
    mode === "edit" && editingRoom
      ? getAllowedTargetStatuses(editingRoom.status)
      : [...ROOM_STATUSES];
  const categoryChangeAllowed =
    mode === "edit" && editingRoom ? canChangeRoomCategory(editingRoom) : true;

  function switchToAddMode() {
    const defaultHotel = hotels[0] ?? FALLBACK_HOTELS[0];
    setMode("add");
    setEditingRoomId(null);
    setForm({
      hotelId: defaultHotel.id,
      hotelCode: defaultHotel.code,
      hotelName: defaultHotel.name,
      roomNumber: "",
      category: "Standard",
      floor: "1st Floor",
      location: "",
      description: "",
      status: "Available",
      housekeepingStatus: "Clean & Inspected",
      statusReason: "",
    });
    setErrors({});
  }

  function switchToEditMode() {
    const defaultHotel = hotels[0] ?? FALLBACK_HOTELS[0];
    const target =
      (queryId ? rooms.find((r) => r.id === queryId) : null) ??
      rooms.find((r) => r.roomNumber === "402") ??
      rooms[0];
    if (!target) return;
    setMode("edit");
    setEditingRoomId(target.id);
    setForm({
      hotelId: target.hotelId ?? defaultHotel.id,
      hotelCode: target.hotelCode ?? defaultHotel.code,
      hotelName: target.hotelName ?? defaultHotel.name,
      roomNumber: target.roomNumber,
      category: target.category,
      floor: target.floor,
      location: target.location,
      description: target.description,
      status: target.status,
      housekeepingStatus:
        target.housekeepingStatus ?? defaultHousekeepingStatus(target.status),
      statusReason: "",
    });
    setErrors({});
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

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (hotelsLoading) return;

    const currentRooms = loadRoomInventory();
    const resolvedHotel = selectedHotel ?? hotels[0] ?? FALLBACK_HOTELS[0];
    const resolvedHotelId = form.hotelId ?? resolvedHotel.id;
    const resolvedHotelCode = form.hotelCode ?? resolvedHotel.code;
    const resolvedHotelName = form.hotelName ?? resolvedHotel.name;

    const targetEditId = mode === "edit" && editingRoom ? editingRoom.id : undefined;
    const primaryHotel = hotels[0];
    const isPrimaryHotel =
      primaryHotel &&
      (resolvedHotelId ?? resolvedHotelCode) === (primaryHotel.id ?? primaryHotel.code);

    const sameHotelRooms = currentRooms.filter((r) => {
      const hasHotelBinding = Boolean(r.hotelId || r.hotelCode || r.hotelName);
      if (!hasHotelBinding) return Boolean(isPrimaryHotel);
      if (resolvedHotelId && r.hotelId) return r.hotelId === resolvedHotelId;
      if (r.hotelCode && resolvedHotelCode) {
        return r.hotelCode.toLowerCase() === resolvedHotelCode.toLowerCase();
      }
      return false;
    });

    const validationErrors = validateRoomForm(form, sameHotelRooms, targetEditId);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    const nowTs = formatTimestampNow();
    const trimmedNumber = form.roomNumber.trim();
    const trimmedFloor = form.floor.trim();
    const trimmedLocation = form.location.trim();
    const trimmedDesc = form.description.trim();

    if (mode === "edit" && editingRoom) {
      const statusChanged = editingRoom.status !== form.status;
      const updatedRooms = currentRooms.map((r) => {
        if (r.id !== editingRoom.id) return r;
        const nextHistory = statusChanged
          ? [
              {
                id: `hist-${Date.now()}`,
                previousStatus: r.status,
                newStatus: form.status,
                reason:
                  form.statusReason?.trim() ||
                  `Status updated from ${r.status} to ${form.status}`,
                changedBy: actorName,
                changedAt: nowTs,
              },
              ...r.statusHistory,
            ]
          : r.statusHistory;
        return {
          ...r,
          hotelId: resolvedHotelId,
          hotelCode: resolvedHotelCode,
          hotelName: resolvedHotelName,
          roomNumber: trimmedNumber,
          category: form.category as RoomCategory,
          floor: trimmedFloor,
          location: trimmedLocation,
          description: trimmedDesc,
          status: form.status,
          housekeepingStatus:
            form.housekeepingStatus ?? defaultHousekeepingStatus(form.status),
          statusHistory: nextHistory,
        };
      });
      saveRoomInventory(updatedRooms);
      saveSelectedHotelKey(resolvedHotelId ?? resolvedHotelCode);
      setRoomInventoryFlashToast(`Room ${trimmedNumber} updated successfully.`);
      router.push("/dashboard/room-inventory");
    } else {
      const newRoom: RoomRecord = {
        id: `room-${Date.now()}-${trimmedNumber}`,
        hotelId: resolvedHotelId,
        hotelCode: resolvedHotelCode,
        hotelName: resolvedHotelName,
        roomNumber: trimmedNumber,
        category: form.category as RoomCategory,
        floor: trimmedFloor,
        location: trimmedLocation || "Main Wing",
        description: trimmedDesc,
        status: form.status,
        housekeepingStatus:
          form.housekeepingStatus ?? defaultHousekeepingStatus(form.status),
        blocks: [],
        statusHistory: [
          {
            id: `hist-${Date.now()}`,
            previousStatus: null,
            newStatus: form.status,
            reason: "Room added to inventory",
            changedBy: actorName,
            changedAt: nowTs,
          },
        ],
      };
      const updatedRooms = [newRoom, ...currentRooms];
      saveRoomInventory(updatedRooms);
      saveSelectedHotelKey(resolvedHotelId ?? resolvedHotelCode);
      setRoomInventoryFlashToast(`Room ${trimmedNumber} added to inventory.`);
      router.push("/dashboard/room-inventory");
    }
  }

  const inService = form.status !== "Maintenance";

  return (
    <div className="min-h-screen flex bg-surface text-on-surface font-body antialiased">
      {/* Original Left Sidebar from add-edit-room.html */}
      <aside className="w-[260px] shrink-0 bg-surface-card border-r border-border min-h-screen hidden lg:flex flex-col">
        <div className="h-16 px-gutter-xl flex items-center border-b border-border shrink-0">
          <Link href="/dashboard" prefetch={false} className="flex items-center gap-gutter-sm rounded-sm">
            {logoUrl && !logoError ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={logoUrl}
                  alt={companyName || "VCONVENTION"}
                  onError={() => setLogoError(true)}
                  className="h-8 w-auto max-w-[160px] object-contain"
                />
                <span className="sr-only">{companyName || "VCONVENTION"}</span>
              </>
            ) : (
              <span
                data-design-text-token="section-heading"
                className="font-section text-section-heading tracking-tight text-on-surface"
              >
                {companyName || "VCONVENTION"}
              </span>
            )}
          </Link>
        </div>

        <nav
          aria-label="Main Navigation"
          className="flex-1 overflow-y-auto px-gutter-md py-gutter-lg flex flex-col gap-gutter-xs"
        >
          {/* Dashboard */}
          <div className="nav-group" data-open={openGroups.dashboard ? "true" : "false"}>
            <button
              type="button"
              onClick={() => toggleNavGroup("dashboard")}
              className="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted"
              aria-expanded={openGroups.dashboard}
            >
              <span className="flex items-center gap-gutter-md">
                <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect width="7" height="9" x="3" y="3" rx="1" />
                  <rect width="7" height="5" x="14" y="3" rx="1" />
                  <rect width="7" height="9" x="14" y="12" rx="1" />
                  <rect width="7" height="5" x="3" y="16" rx="1" />
                </svg>
                <span data-design-text-token="label-md" className="font-label text-label-md">
                  Dashboard
                </span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {openGroups.dashboard ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
              </svg>
            </button>
            <div className={`nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs ${openGroups.dashboard ? "" : "hidden"}`}>
              <Link href="/dashboard" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm">
                  Overview Dashboard
                </span>
              </Link>
            </div>
          </div>

          {/* Hotel Management */}
          <div className="nav-group" data-open={openGroups["hotel-management"] ? "true" : "false"}>
            <button
              type="button"
              onClick={() => toggleNavGroup("hotel-management")}
              className="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted"
              aria-expanded={openGroups["hotel-management"]}
            >
              <span className="flex items-center gap-gutter-md">
                <svg className="w-4 h-4 text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
                  <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
                  <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
                  <path d="M10 6h4" />
                  <path d="M10 10h4" />
                  <path d="M10 14h4" />
                  <path d="M10 18h4" />
                </svg>
                <span data-design-text-token="label-md" className="font-label text-label-md">
                  Hotel Management
                </span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {openGroups["hotel-management"] ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
              </svg>
            </button>
            <div className={`nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs ${openGroups["hotel-management"] ? "" : "hidden"}`}>
              <Link href="/dashboard/hotels-organisations" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm">
                  Hotels / Organisations
                </span>
              </Link>
              <Link href="/dashboard/room-categories" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm">
                  Room Categories
                </span>
              </Link>
              <Link href="/dashboard/room-pricing" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm">
                  Room Pricing
                </span>
              </Link>
              <Link href="/dashboard/room-inventory" prefetch={false} className="flex items-center px-gutter-md py-gutter-sm rounded-control bg-primary-container text-primary">
                <span data-design-text-token="label-md" className="font-label text-label-md whitespace-nowrap">
                  Room Inventory
                </span>
              </Link>
              <Link href="/dashboard/room-availability" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm">
                  Room Availability
                </span>
              </Link>
              <Link href="/dashboard/room-assets-amenities" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm">
                  Room Assets &amp; Amenities
                </span>
              </Link>
              <Link href="/dashboard/service-manager-assignments" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm">
                  Service Manager Assignments
                </span>
              </Link>
            </div>
          </div>

          {/* Reservations */}
          <div className="nav-group" data-open={openGroups.reservations ? "true" : "false"}>
            <button
              type="button"
              onClick={() => toggleNavGroup("reservations")}
              className="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted"
              aria-expanded={openGroups.reservations}
            >
              <span className="flex items-center gap-gutter-md">
                <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M8 2v4" />
                  <path d="M16 2v4" />
                  <rect width="18" height="18" x="3" y="4" rx="2" />
                  <path d="M3 10h18" />
                </svg>
                <span data-design-text-token="label-md" className="font-label text-label-md">
                  Reservations
                </span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {openGroups.reservations ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
              </svg>
            </button>
            <div className={`nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs ${openGroups.reservations ? "" : "hidden"}`}>
              <Link href="/dashboard/all-reservations" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">All Reservations</span>
              </Link>
              <Link href="/dashboard/availability-calendar" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Availability Calendar</span>
              </Link>
              <Link href="/dashboard/walk-in-booking" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Walk-In Booking</span>
              </Link>
              <Link href="/dashboard/guest-management" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Guest Management</span>
              </Link>
              <Link href="/dashboard/check-ins" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Check-Ins</span>
              </Link>
              <Link href="/dashboard/checkouts" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Checkouts</span>
              </Link>
              <Link href="/dashboard/stay-extensions" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Stay Extensions</span>
              </Link>
            </div>
          </div>

          {/* Channel Partners / OTA */}
          <div className="nav-group" data-open={openGroups.ota ? "true" : "false"}>
            <button
              type="button"
              onClick={() => toggleNavGroup("ota")}
              className="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted"
              aria-expanded={openGroups.ota}
            >
              <span className="flex items-center gap-gutter-md">
                <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
                  <path d="M2 12h20" />
                </svg>
                <span data-design-text-token="label-md" className="font-label text-label-md">
                  Channel Partners / OTA
                </span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {openGroups.ota ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
              </svg>
            </button>
            <div className={`nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs ${openGroups.ota ? "" : "hidden"}`}>
              <Link href="/dashboard/channel-connections" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Channel Connections</span>
              </Link>
              <Link href="/dashboard/ota-reservations" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">OTA Reservations</span>
              </Link>
              <Link href="/dashboard/room-rate-mapping" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Room &amp; Rate Mapping</span>
              </Link>
              <Link href="/dashboard/availability-sync" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Availability Synchronisation</span>
              </Link>
              <Link href="/dashboard/sync-monitor" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Synchronisation Monitor</span>
              </Link>
            </div>
          </div>

          {/* Room Operations */}
          <div className="nav-group" data-open={openGroups["room-operations"] ? "true" : "false"}>
            <button
              type="button"
              onClick={() => toggleNavGroup("room-operations")}
              className="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted"
              aria-expanded={openGroups["room-operations"]}
            >
              <span className="flex items-center gap-gutter-md">
                <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect width="8" height="4" x="8" y="2" rx="1" ry="1" />
                  <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
                  <path d="m9 14 2 2 4-4" />
                </svg>
                <span data-design-text-token="label-md" className="font-label text-label-md">
                  Room Operations
                </span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {openGroups["room-operations"] ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
              </svg>
            </button>
            <div className={`nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs ${openGroups["room-operations"] ? "" : "hidden"}`}>
              <Link href="/dashboard/room-inspections" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Room Inspections</span>
              </Link>
              <Link href="/dashboard/asset-checklists" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Asset Checklists</span>
              </Link>
              <Link href="/dashboard/amenity-checklists" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Amenity Checklists</span>
              </Link>
              <Link href="/dashboard/room-readiness" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Room Readiness</span>
              </Link>
              <Link href="/dashboard/misc-charges" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Miscellaneous Charges</span>
              </Link>
            </div>
          </div>

          {/* Payments & Billing */}
          <div className="nav-group" data-open={openGroups.payments ? "true" : "false"}>
            <button
              type="button"
              onClick={() => toggleNavGroup("payments")}
              className="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted"
              aria-expanded={openGroups.payments}
            >
              <span className="flex items-center gap-gutter-md">
                <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect width="20" height="14" x="2" y="5" rx="2" />
                  <line x1="2" x2="22" y1="10" y2="10" />
                </svg>
                <span data-design-text-token="label-md" className="font-label text-label-md">
                  Payments &amp; Billing
                </span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {openGroups.payments ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
              </svg>
            </button>
            <div className={`nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs ${openGroups.payments ? "" : "hidden"}`}>
              <Link href="/dashboard/payment-transactions" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Payment Transactions</span>
              </Link>
              <Link href="/dashboard/edc-payments" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">EDC Payments</span>
              </Link>
              <Link href="/dashboard/cash-collections" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Cash Collections</span>
              </Link>
              <Link href="/dashboard/invoices" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Invoices</span>
              </Link>
              <Link href="/dashboard/outstanding-payments" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Outstanding Payments</span>
              </Link>
            </div>
          </div>

          {/* Users & Access */}
          <div className="nav-group" data-open={openGroups.users ? "true" : "false"}>
            <button
              type="button"
              onClick={() => toggleNavGroup("users")}
              className="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted"
              aria-expanded={openGroups.users}
            >
              <span className="flex items-center gap-gutter-md">
                <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
                <span data-design-text-token="label-md" className="font-label text-label-md">
                  Users &amp; Access
                </span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {openGroups.users ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
              </svg>
            </button>
            <div className={`nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs ${openGroups.users ? "" : "hidden"}`}>
              <Link href="/dashboard/all-users" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">All Users</span>
              </Link>
              <Link href="/dashboard/roles-permissions" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Roles &amp; Permissions</span>
              </Link>
            </div>
          </div>

          {/* Reports & Analytics */}
          <div className="nav-group" data-open={openGroups.reports ? "true" : "false"}>
            <button
              type="button"
              onClick={() => toggleNavGroup("reports")}
              className="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted"
              aria-expanded={openGroups.reports}
            >
              <span className="flex items-center gap-gutter-md">
                <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 3v18h18" />
                  <path d="M18 17V9" />
                  <path d="M13 17V5" />
                  <path d="M8 17v-3" />
                </svg>
                <span data-design-text-token="label-md" className="font-label text-label-md">
                  Reports &amp; Analytics
                </span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {openGroups.reports ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
              </svg>
            </button>
            <div className={`nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs ${openGroups.reports ? "" : "hidden"}`}>
              <Link href="/dashboard/reservation-reports" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Reservation Reports</span>
              </Link>
              <Link href="/dashboard/occupancy-reports" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Occupancy Reports</span>
              </Link>
              <Link href="/dashboard/revenue-reports" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Revenue Reports</span>
              </Link>
              <Link href="/dashboard/payment-reports" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Payment Reports</span>
              </Link>
              <Link href="/dashboard/gst-reports" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">GST Reports</span>
              </Link>
              <Link href="/dashboard/ota-reports" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">OTA Reports</span>
              </Link>
              <Link href="/dashboard/inspection-reports" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Inspection Reports</span>
              </Link>
            </div>
          </div>

          {/* Branding */}
          <Link
            href="/dashboard/branding"
            prefetch={false}
            className="w-full flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted"
          >
            <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
              <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
              <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
              <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
              <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
            </svg>
            <span data-design-text-token="label-md" className="font-label text-label-md">
              Branding
            </span>
          </Link>

          {/* Settings */}
          <div className="nav-group" data-open={openGroups.settings ? "true" : "false"}>
            <button
              type="button"
              onClick={() => toggleNavGroup("settings")}
              className="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted"
              aria-expanded={openGroups.settings}
            >
              <span className="flex items-center gap-gutter-md">
                <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                <span data-design-text-token="label-md" className="font-label text-label-md">
                  Settings
                </span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {openGroups.settings ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
              </svg>
            </button>
            <div className={`nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs ${openGroups.settings ? "" : "hidden"}`}>
              <Link href="/dashboard/hotel-settings" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Hotel Settings</span>
              </Link>
              <Link href="/dashboard/payment-config" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Payment Configuration</span>
              </Link>
              <Link href="/dashboard/gst-config" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">GST Configuration</span>
              </Link>
              <Link href="/dashboard/invoice-settings" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Invoice Settings</span>
              </Link>
              <Link href="/dashboard/dropdown-settings" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Dropdown Settings</span>
              </Link>
              <Link href="/dashboard/audit-logs" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span className="font-supporting text-supporting-sm">Audit Logs</span>
              </Link>
            </div>
          </div>
        </nav>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Header */}
        <header className="h-16 bg-surface-card border-b border-border px-gutter-xl flex items-center justify-end gap-gutter-md sticky top-0 z-20">
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              aria-label="Notifications"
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
              <span className="absolute top-1.5 right-1.5 inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-primary text-on-primary font-supporting text-[10px] font-medium leading-none">
                4
              </span>
            </button>
            {notifOpen ? (
              <div className="absolute right-0 mt-gutter-sm w-80 bg-surface-card border border-border rounded-card shadow-sm z-30 overflow-hidden">
                <div className="px-gutter-lg py-gutter-md border-b border-border flex items-center justify-between">
                  <span className="font-body text-card-title text-on-surface">Notifications</span>
                  <span className="font-supporting text-supporting-sm text-primary">4 unread</span>
                </div>
              </div>
            ) : null}
          </div>

          <div className="relative" ref={profileRef}>
            <button
              type="button"
              aria-label="User profile menu"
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
                  href="#logout"
                  onClick={handleLogout}
                  className="flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm text-on-error-container hover:bg-error-container"
                >
                  <span className="font-body text-body-md">Logout</span>
                </a>
              </div>
            ) : null}
          </div>
        </header>

        {/* Main Content — exact layout from add-edit-room.html */}
        <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl max-w-5xl">
          <div className="flex flex-col gap-gutter-md">
            <Link
              href="/dashboard/room-inventory"
              prefetch={false}
              className="inline-flex items-center gap-gutter-xs text-on-surface-muted hover:text-primary w-fit"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m12 19-7-7 7-7" />
                <path d="M19 12H5" />
              </svg>
              <span data-design-text-token="label-md" className="font-label text-label-md">
                Back to Room Inventory
              </span>
            </Link>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <h1 data-design-text-token="page-title" className="font-title text-page-title text-on-surface">
                  {fixedMode === "add"
                    ? "Add Room"
                    : fixedMode === "edit"
                      ? editingRoom
                        ? `Edit Room ${editingRoom.roomNumber}`
                        : "Edit Room"
                      : "Add / Edit Room"}
                </h1>
                <p data-design-text-token="body-md" className="font-body text-body-md text-on-surface-muted">
                  {fixedMode === "edit"
                    ? "Update physical room details, housekeeping status, and operational status for V Convention."
                    : "Register a physical room unit, assign its floor, wing, and operational status for V Convention."}
                </p>
              </div>

              {!fixedMode ? (
                <div className="inline-flex items-center p-1 rounded-control bg-surface-muted border border-border self-start">
                  <button
                    type="button"
                    onClick={switchToEditMode}
                    className={
                      mode === "edit"
                        ? "px-gutter-md py-1.5 rounded-control bg-surface-card text-on-surface border border-border shadow-sm font-label text-label-md"
                        : "px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface font-label text-label-md"
                    }
                  >
                    <span data-design-text-token="label-md">
                      {editingRoom ? `Edit: Room ${editingRoom.roomNumber}` : "Edit Room"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={switchToAddMode}
                    className={
                      mode === "add"
                        ? "px-gutter-md py-1.5 rounded-control bg-surface-card text-on-surface border border-border shadow-sm font-label text-label-md"
                        : "px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface font-label text-label-md"
                    }
                  >
                    <span data-design-text-token="label-md">Add New Room</span>
                  </button>
                </div>
              ) : null}
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            noValidate
            className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-xl"
          >
            <section className="flex flex-col gap-gutter-lg">
              <div className="pb-gutter-md border-b border-border flex items-center justify-between">
                <div>
                  <h2 data-design-text-token="section-heading" className="font-section text-section-heading text-on-surface">
                    Physical Room Details
                  </h2>
                  <p data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                    Unit number, category mapping, and floor location.
                  </p>
                </div>
                <span
                  className={`inline-flex items-center px-2.5 py-1 rounded-full font-supporting text-supporting-sm ${
                    inService
                      ? "bg-success-container text-on-success-container"
                      : "bg-error-container text-on-error-container"
                  }`}
                >
                  <span data-design-text-token="supporting-sm">
                    {inService ? "In Service" : "Maintenance"}
                  </span>
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rm-hotel-name" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
                    Hotel Name
                  </label>
                  <select
                    id="rm-hotel-name"
                    disabled={hotelsLoading || mode === "edit"}
                    value={form.hotelName ?? hotels[0]?.name ?? ""}
                    onChange={(e) => {
                      if (mode === "edit") return;
                      const matched = hotels.find((h) => h.name === e.target.value);
                      handleSelectHotel(matched, { name: e.target.value });
                    }}
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer disabled:bg-surface-muted disabled:text-on-surface-muted disabled:cursor-not-allowed"
                  >
                    {hotels.map((hotel) => (
                      <option key={hotel.id ?? hotel.code} value={hotel.name}>
                        {hotel.name}
                      </option>
                    ))}
                  </select>
                  {mode === "edit" ? (
                    <span className="font-supporting text-supporting-sm text-on-surface-muted">
                      Hotel cannot be changed for an existing room.
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rm-hotel-code" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
                    Hotel Code
                  </label>
                  <select
                    id="rm-hotel-code"
                    disabled={hotelsLoading || mode === "edit"}
                    value={form.hotelCode ?? hotels[0]?.code ?? ""}
                    onChange={(e) => {
                      if (mode === "edit") return;
                      const matched = hotels.find((h) => h.code === e.target.value);
                      handleSelectHotel(matched, { code: e.target.value });
                    }}
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer disabled:bg-surface-muted disabled:text-on-surface-muted disabled:cursor-not-allowed"
                  >
                    {hotels.map((hotel) => (
                      <option key={hotel.id ?? hotel.code} value={hotel.code}>
                        {hotel.code}
                      </option>
                    ))}
                  </select>
                  {mode === "edit" ? (
                    <span className="font-supporting text-supporting-sm text-on-surface-muted">
                      Hotel code is locked after creation.
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rm-num" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
                    Room Number <span className="text-error">*</span>
                  </label>
                  <input
                    id="rm-num"
                    type="text"
                    value={form.roomNumber}
                    onChange={(e) => setForm((f) => ({ ...f, roomNumber: e.target.value }))}
                    placeholder="e.g. 402"
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                  {errors.roomNumber ? (
                    <span className="font-supporting text-supporting-sm text-error">
                      {errors.roomNumber}
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rm-cat" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
                    Room Category <span className="text-error">*</span>
                  </label>
                  <select
                    id="rm-cat"
                    value={form.category}
                    disabled={!categoryChangeAllowed}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, category: e.target.value as RoomCategory }))
                    }
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:bg-surface-muted disabled:text-on-surface-muted disabled:cursor-not-allowed"
                  >
                    {ROOM_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  {!categoryChangeAllowed && editingRoom ? (
                    <span className="font-supporting text-supporting-sm text-on-surface-muted">
                      Category cannot be changed while room is {editingRoom.status}.
                    </span>
                  ) : null}
                  {errors.category ? (
                    <span className="font-supporting text-supporting-sm text-error">
                      {errors.category}
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rm-floor" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
                    Floor <span className="text-error">*</span>
                  </label>
                  <select
                    id="rm-floor"
                    value={form.floor}
                    onChange={(e) => setForm((f) => ({ ...f, floor: e.target.value }))}
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
                  >
                    {floorOptions.map((fl) => (
                      <option key={fl} value={fl}>
                        {fl}
                      </option>
                    ))}
                  </select>
                  {errors.floor ? (
                    <span className="font-supporting text-supporting-sm text-error">
                      {errors.floor}
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rm-housekeeping" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
                    Housekeeping Status
                  </label>
                  <select
                    id="rm-housekeeping"
                    value={form.housekeepingStatus ?? defaultHousekeepingStatus(form.status)}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        housekeepingStatus: e.target.value as HousekeepingStatus,
                      }))
                    }
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    {HOUSEKEEPING_STATUSES.map((hk) => (
                      <option key={hk} value={hk}>
                        {hk}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5 md:col-span-2">
                  <label htmlFor="rm-location" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
                    Location / Wing
                  </label>
                  <input
                    id="rm-location"
                    type="text"
                    value={form.location}
                    onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                    placeholder="e.g. Executive Wing • Pool View"
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div className="flex flex-col gap-1.5 md:col-span-2">
                  <label htmlFor="rm-notes" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
                    Room Description / Special Notes
                  </label>
                  <input
                    id="rm-notes"
                    type="text"
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                    placeholder="Corner Courtyard View • Connecting Door to 401"
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                {mode === "edit" && editingRoom && editingRoom.status !== form.status ? (
                  <div className="flex flex-col gap-1.5 md:col-span-2">
                    <label htmlFor="rm-reason" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
                      Status Change Reason (Optional)
                    </label>
                    <input
                      id="rm-reason"
                      type="text"
                      value={form.statusReason ?? ""}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, statusReason: e.target.value }))
                      }
                      placeholder="Reason for updating room status..."
                      className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                ) : null}
              </div>
            </section>

            <section className="flex flex-col gap-gutter-lg pt-gutter-md border-t border-border">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md p-gutter-lg rounded-control bg-surface border border-border">
                <div>
                  <label
                    htmlFor="rm-operational-status"
                    data-design-text-token="label-md"
                    className="font-label text-label-md text-on-surface block"
                  >
                    Operational Status
                  </label>
                  <p data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm text-on-surface-muted">
                    Select the current operational status for this room.
                  </p>
                </div>
                <div className="flex flex-col gap-1">
                  <select
                    id="rm-operational-status"
                    aria-label="Operational Status"
                    value={form.status}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, status: e.target.value as RoomStatus }))
                    }
                    className="h-10 pl-gutter-md pr-9 min-w-[180px] rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
                  >
                    {allowedStatuses.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                  {errors.status ? (
                    <span className="font-supporting text-supporting-sm text-error">
                      {errors.status}
                    </span>
                  ) : null}
                </div>
              </div>
            </section>

            <footer className="pt-gutter-lg border-t border-border flex items-center justify-end gap-gutter-md">
              <Link
                href="/dashboard/room-inventory"
                prefetch={false}
                className="inline-flex items-center justify-center h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
              >
                <span data-design-text-token="label-md">Cancel</span>
              </Link>
              <button
                type="submit"
                disabled={hotelsLoading}
                className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-md"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                <span data-design-text-token="label-md">Save Room</span>
              </button>
            </footer>
          </form>
        </main>
      </div>
    </div>
  );
}
