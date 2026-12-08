"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AdminSidebar } from "@/components/dashboard/admin-sidebar";
import { PermissionGate } from "@/components/permissions/permission-gate";
import {
  FALLBACK_HOTELS,
  HOUSEKEEPING_STATUSES,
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
  type AssignedRoomAssetAmenity,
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
  const [hotelCategories, setHotelCategories] = useState<string[]>([]);
  const [hotelCategoryEntries, setHotelCategoryEntries] = useState<
    Array<{ id: string; name: string }>
  >([]);
  const [loadedCategoriesHotelId, setLoadedCategoriesHotelId] = useState<string | null>(null);
  const [catalogItems, setCatalogItems] = useState<
    Array<
      AssignedRoomAssetAmenity & {
        hotelId?: string | null;
        roomCategories: string[];
        isActive: boolean;
      }
    >
  >([]);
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
  const categoriesLoading =
    Boolean(form.hotelId) && loadedCategoriesHotelId !== form.hotelId;
  const visibleCategories = form.hotelId ? hotelCategories : [];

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
    let active = true;
    fetch("/api/room-assets-amenities", { credentials: "same-origin", cache: "no-store" })
      .then((res) => res.json())
      .then(
        (body: {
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
        }) => {
          if (active && body.ok && Array.isArray(body.data?.items)) {
            setCatalogItems(
              body.data.items
                .filter((item) => item.isActive !== false)
                .map((item) => ({
                  id: item.id,
                  hotelId: item.hotelId ?? null,
                  name: item.name,
                  kind: item.kind,
                  itemTypeLabel: item.itemTypeLabel,
                  replacementCost: item.replacementCost ?? null,
                  roomCategories: Array.isArray(item.roomCategories) ? item.roomCategories : [],
                  isActive: item.isActive !== false,
                })),
            );
          }
        },
      )
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const targetHotelId = form.hotelId;
    if (!targetHotelId) {
      return;
    }
    let active = true;
    fetch(`/api/room-categories?activeOnly=true&hotelId=${encodeURIComponent(targetHotelId)}`, {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then((res) => res.json())
      .then(
        (body: {
          ok?: boolean;
          data?: { categories?: Array<{ id?: string; name?: string }> };
        }) => {
          if (!active) return;
          const rawCategories =
            body.ok && Array.isArray(body.data?.categories) ? body.data.categories : [];
          const entries = rawCategories
            .filter(
              (cat): cat is { id: string; name: string } =>
                typeof cat.id === "string" &&
                typeof cat.name === "string" &&
                cat.name.trim().length > 0,
            )
            .map((cat) => ({ id: cat.id, name: cat.name.trim() }));
          const names = Array.from(new Set(entries.map((cat) => cat.name)));
          setHotelCategoryEntries(entries);
          setHotelCategories(names);
        setLoadedCategoriesHotelId(targetHotelId);
        setForm((prev) => {
          if (names.length === 0) {
            return mode === "edit" ? prev : { ...prev, category: "" };
          }
          if (names.includes(prev.category)) return prev;
          return { ...prev, category: names[0] };
        });
      })
      .catch(() => {
        if (active) {
          setHotelCategories([]);
          setLoadedCategoriesHotelId(targetHotelId);
        }
      });

    return () => {
      active = false;
    };
  }, [form.hotelId, mode]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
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
    }, 0);
    return () => window.clearTimeout(timer);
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

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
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
    const categoryKey = form.category.trim().toLowerCase();
    const matchedAssetsAmenities: AssignedRoomAssetAmenity[] = catalogItems
      .filter(
        (item) =>
          (!item.hotelId || !resolvedHotelId || item.hotelId === resolvedHotelId) &&
          item.roomCategories.some((cat) => cat.trim().toLowerCase() === categoryKey),
      )
      .map(({ id, name, kind, itemTypeLabel, replacementCost }) => ({
        id,
        name,
        kind,
        itemTypeLabel,
        replacementCost,
      }));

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
          assignedAssetsAmenities:
            r.category !== form.category || !r.assignedAssetsAmenities
              ? matchedAssetsAmenities
              : r.assignedAssetsAmenities,
          statusHistory: nextHistory,
        };
      });
      saveRoomInventory(updatedRooms);
      saveSelectedHotelKey(resolvedHotelId ?? resolvedHotelCode);
      setRoomInventoryFlashToast(`Room ${trimmedNumber} updated successfully.`);
      router.push("/dashboard/room-inventory");
    } else {
      const categoryEntry = hotelCategoryEntries.find(
        (c) => c.name.toLowerCase() === categoryKey,
      );
      let createdId = `room-${Date.now()}-${trimmedNumber}`;
      if (resolvedHotelId && categoryEntry?.id) {
        try {
          const res = await fetch("/api/rooms", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              hotelId: resolvedHotelId,
              categoryId: categoryEntry.id,
              roomNumber: trimmedNumber,
              floor: trimmedFloor,
              location: trimmedLocation || "Main Wing",
              description: trimmedDesc || null,
              status: form.status.toLowerCase(),
              amenitiesSummary: matchedAssetsAmenities.map((item) => item.name),
            }),
          });
          const body = (await res.json().catch(() => null)) as {
            ok?: boolean;
            data?: { room?: { id?: string } };
            error?: { message?: string };
          } | null;
          if (!res.ok || !body?.ok) {
            setErrors({
              roomNumber: body?.error?.message ?? "Failed to create room.",
            });
            return;
          }
          if (body.data?.room?.id) {
            createdId = body.data.room.id;
          }
        } catch {
          setErrors({ roomNumber: "Failed to save room to database." });
          return;
        }
      }

      const newRoom: RoomRecord = {
        id: createdId,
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
        assignedAssetsAmenities: matchedAssetsAmenities,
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
      <AdminSidebar activeHref="/dashboard/room-inventory" companyName={companyName} logoUrl={logoUrl} />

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
        <main className="flex-1 w-full p-gutter-xl flex flex-col gap-gutter-xl">
          <div className="sticky top-16 z-10 -mx-gutter-xl -mt-gutter-xl border-b border-border bg-surface/95 px-gutter-xl py-gutter-md backdrop-blur-sm flex flex-col gap-gutter-sm">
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

              <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
                {!fixedMode ? (
                  <div className="inline-flex items-center p-1 rounded-control bg-surface-muted border border-border">
                    <PermissionGate permission="rooms.update" hotelId={editingRoom?.hotelId ?? form.hotelId}>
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
                    </PermissionGate>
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

                <Link
                  href="/dashboard/room-inventory"
                  prefetch={false}
                  className="inline-flex items-center justify-center h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
                >
                  Cancel
                </Link>
                <PermissionGate
                  permission={mode === "edit" ? "rooms.update" : "rooms.create"}
                  hotelId={editingRoom?.hotelId ?? form.hotelId}
                >
                  <button
                    type="submit"
                    form="add-edit-room-form"
                    disabled={hotelsLoading}
                    className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-md shadow-sm"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                    <span>{mode === "edit" ? "Update Room" : "Save Room"}</span>
                  </button>
                </PermissionGate>
              </div>
            </div>
          </div>

          <form
            id="add-edit-room-form"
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
                    disabled={!categoryChangeAllowed || categoriesLoading}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, category: e.target.value as RoomCategory }))
                    }
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:bg-surface-muted disabled:text-on-surface-muted disabled:cursor-not-allowed"
                  >
                    {categoriesLoading ? (
                      <option value="">Loading categories...</option>
                    ) : visibleCategories.length === 0 ? (
                      mode === "edit" && form.category ? (
                        <option value={form.category}>{form.category}</option>
                      ) : (
                        <option value="">No active room categories</option>
                      )
                    ) : (
                      (mode === "edit" &&
                      form.category &&
                      !visibleCategories.includes(form.category)
                        ? [form.category, ...visibleCategories]
                        : visibleCategories
                      ).map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))
                    )}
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
              <PermissionGate
                permission={mode === "edit" ? "rooms.update" : "rooms.create"}
                hotelId={editingRoom?.hotelId ?? form.hotelId}
              >
                <button
                  type="submit"
                  disabled={hotelsLoading}
                  className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-md"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                  <span data-design-text-token="label-md">
                    {mode === "edit" ? "Update Room" : "Save Room"}
                  </span>
                </button>
              </PermissionGate>
            </footer>
          </form>
        </main>
      </div>
    </div>
  );
}
