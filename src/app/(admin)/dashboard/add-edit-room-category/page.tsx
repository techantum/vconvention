"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";

type RoomCategoryDto = {
  id: string;
  hotelId: string;
  hotelName: string;
  name: string;
  code: string;
  roomAreaSqft: number;
  beddingConfiguration: string;
  baseRate: number;
  maxAdults: number;
  maxChildren: number;
  totalRooms: number;
  amenitiesCount: number;
  status: "active" | "inactive";
  createdAt: string;
  updatedAt: string;
};

type HotelOptionDto = {
  id: string;
  name: string;
  code: string;
  status: "active" | "inactive";
};

class ApiRequestError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

async function apiJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: "same-origin", ...options });
  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    data?: T;
    error?: { code?: string; message?: string; details?: Array<{ message?: string }> };
  };
  if (!res.ok || !body?.ok || body.data === undefined) {
    let errMsg = body?.error?.message || "Request failed";
    if (Array.isArray(body?.error?.details) && body.error.details.length > 0) {
      errMsg = body.error.details[0]?.message || errMsg;
    }
    throw new ApiRequestError(errMsg, res.status, body?.error?.code);
  }
  return body.data;
}

const ACTIVE_TAB_CLASS =
  "flex-1 sm:flex-initial text-center px-gutter-md py-1.5 rounded-control bg-surface-card text-on-surface border border-border shadow-sm font-label text-label-md";
const INACTIVE_TAB_CLASS =
  "flex-1 sm:flex-initial text-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface font-label text-label-md";

type FormValues = {
  hotelId: string;
  name: string;
  code: string;
  roomAreaSqft: string;
  beddingConfiguration: string;
  baseRate: string;
  maxAdults: string;
  maxChildren: string;
  isActive: boolean;
};

const EMPTY_FORM: FormValues = {
  hotelId: "1773e26e-cb98-4b0f-a0b3-6de992590b3a",
  name: "",
  code: "",
  roomAreaSqft: "",
  beddingConfiguration: "",
  baseRate: "",
  maxAdults: "",
  maxChildren: "",
  isActive: true,
};

function nextAutoCategoryCode(hotelId: string, existing: RoomCategoryDto[]): string {
  let maxNum = 0;
  for (const cat of existing) {
    if (cat.hotelId !== hotelId) continue;
    const match = /^CAT_(\d+)$/i.exec(String(cat.code ?? "").trim());
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `CAT_${String(maxNum + 1).padStart(2, "0")}`;
}

function AddEditRoomCategoryInner({
  queryId,
  queryHotelId,
  initialEditRequested,
}: {
  queryId: string;
  queryHotelId: string;
  initialEditRequested: boolean;
}) {
  const router = useRouter();

  const [isEditMode, setIsEditMode] = useState(initialEditRequested);
  const [editingId, setEditingId] = useState<string | null>(queryId || null);
  const [editingLabelName, setEditingLabelName] = useState("");
  const [hotels, setHotels] = useState<HotelOptionDto[]>([
    {
      id: "1773e26e-cb98-4b0f-a0b3-6de992590b3a",
      name: "VCONVENTION Sample Hotel",
      code: "VCH-DEMO",
      status: "active",
    },
  ]);
  const [existingCategories, setExistingCategories] = useState<RoomCategoryDto[]>([]);
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false);
  const [form, setForm] = useState<FormValues>(() => ({
    ...EMPTY_FORM,
    hotelId: !initialEditRequested && queryHotelId ? queryHotelId : EMPTY_FORM.hotelId,
  }));
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [dropdownExpanded, setDropdownExpanded] = useState(false);
  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    dashboard: false,
    "hotel-management": true,
    reservations: false,
    ota: false,
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const propertyRef = useRef<HTMLSelectElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const areaRef = useRef<HTMLInputElement>(null);
  const beddingRef = useRef<HTMLInputElement>(null);
  const rateRef = useRef<HTMLInputElement>(null);
  const adultsRef = useRef<HTMLInputElement>(null);
  const childrenRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((message: string, isError = false) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, isError });
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  const showError = useCallback(
    (message: string, focusEl?: HTMLElement | null) => {
      setErrorBanner(message);
      showToast(message, true);
      if (focusEl && typeof focusEl.focus === "function") focusEl.focus();
    },
    [showToast],
  );

  const fillFormFromCategory = useCallback((cat: RoomCategoryDto) => {
    setIsEditMode(true);
    setEditingId(cat.id);
    setEditingLabelName(cat.name ?? "");
    setErrorBanner(null);
    setHotels((prev) =>
      prev.some((h) => h.id === cat.hotelId)
        ? prev
        : [...prev, { id: cat.hotelId, name: cat.hotelName || "VCONVENTION Sample Hotel", code: "", status: "active" }],
    );
    setForm({
      hotelId: cat.hotelId,
      name: cat.name ?? "",
      code: cat.code ?? "",
      roomAreaSqft: cat.roomAreaSqft != null ? String(cat.roomAreaSqft) : "",
      beddingConfiguration: cat.beddingConfiguration ?? "",
      baseRate: cat.baseRate != null ? String(cat.baseRate) : "",
      maxAdults: cat.maxAdults != null ? String(cat.maxAdults) : "",
      maxChildren: cat.maxChildren != null ? String(cat.maxChildren) : "",
      isActive: cat.status !== "inactive",
    });
  }, []);

  const applyAddMode = useCallback(() => {
    setIsEditMode(false);
    setEditingId(null);
    setEditingLabelName("");
    setErrorBanner(null);
    setCodeManuallyEdited(false);
    setForm((prev) => ({
      ...EMPTY_FORM,
      hotelId:
        queryHotelId && hotels.some((h) => h.id === queryHotelId)
          ? queryHotelId
          : (hotels[0]?.id ?? prev.hotelId),
    }));
  }, [hotels, queryHotelId]);

  const loadEditCategory = useCallback(
    async (targetId: string) => {
      try {
        let cat: RoomCategoryDto | null = null;
        if (targetId) {
          const data = await apiJson<{ category: RoomCategoryDto }>(
            `/api/room-categories/${encodeURIComponent(targetId)}`,
          );
          cat = data.category ?? null;
        } else {
          const data = await apiJson<{ categories: RoomCategoryDto[] }>("/api/room-categories");
          cat = data.categories[0] ?? null;
        }
        if (!cat) {
          applyAddMode();
          showError("No room category found to edit. Switched to Add Room Category.");
          return;
        }
        fillFormFromCategory(cat);
      } catch (err: unknown) {
        if (err instanceof ApiRequestError && err.status === 401) {
          router.replace("/login");
          return;
        }
        const message = err instanceof Error ? err.message : "Failed to load room category details.";
        showError(message);
      }
    },
    [applyAddMode, fillFormFromCategory, router, showError],
  );

  useEffect(() => {
    document.title = `${isEditMode ? "Edit Room Category" : "Add Room Category"} — VCONVENTION Super Admin`;
  }, [isEditMode]);

  useEffect(() => {
    let active = true;

    apiJson<{ categories: RoomCategoryDto[] }>("/api/room-categories")
      .then((data) => {
        if (!active || !Array.isArray(data.categories)) return;
        setExistingCategories(data.categories);
      })
      .catch(() => {
        // Ignore non-fatal prefetch failure; server validates uniqueness on save.
      });

    apiJson<{ hotels: HotelOptionDto[] }>("/api/hotels?status=active")
      .then((data) => {
        if (!active || !data.hotels || data.hotels.length === 0) return;
        setHotels(data.hotels);
        setForm((prev) => ({
          ...prev,
          hotelId:
            !initialEditRequested && queryHotelId && data.hotels.some((h) => h.id === queryHotelId)
              ? queryHotelId
              : data.hotels.some((h) => h.id === prev.hotelId)
                ? prev.hotelId
                : data.hotels[0]!.id,
        }));
      })
      .catch((err: unknown) => {
        if (err instanceof ApiRequestError && err.status === 401) {
          router.replace("/login");
        }
      });

    if (initialEditRequested) {
      void Promise.resolve().then(() => {
        if (active) {
          void loadEditCategory(queryId);
        }
      });
    }

    return () => {
      active = false;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
    // Run initial load on mount / URL query change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialEditRequested, queryId]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as Node | null;
      if (notifRef.current && target && !notifRef.current.contains(target)) setNotifOpen(false);
      if (profileRef.current && target && !profileRef.current.contains(target)) setProfileOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setNotifOpen(false);
        setProfileOpen(false);
        setMobileSidebarOpen(false);
      }
    }
    document.addEventListener("click", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("click", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;
    setErrorBanner(null);

    const hotelId = form.hotelId.trim();
    const name = form.name.trim();
    const code = form.code.trim().toUpperCase();
    const areaRaw = form.roomAreaSqft.trim();
    const bedding = form.beddingConfiguration.trim();
    const rateRaw = form.baseRate.trim();
    const adultsRaw = form.maxAdults.trim();
    const childrenRaw = form.maxChildren.trim();
    const status = form.isActive ? "active" : "inactive";

    if (!hotelId) return showError("Please select a property.", propertyRef.current);
    if (!name) return showError("Category name is required.", nameRef.current);
    if (!code) return showError("Category code is required.", codeRef.current);
    if (!/^[A-Za-z0-9_-]{2,32}$/.test(code)) {
      return showError(
        "Category code must be 2–32 characters using letters, numbers, hyphens, or underscores.",
        codeRef.current,
      );
    }

    const roomAreaSqft = Number(areaRaw);
    if (!areaRaw || !Number.isFinite(roomAreaSqft) || roomAreaSqft <= 0 || !Number.isInteger(roomAreaSqft)) {
      return showError("Room area must be a whole number greater than 0 sq. ft.", areaRef.current);
    }
    if (!bedding) return showError("Bedding configuration is required.", beddingRef.current);

    const baseRate = Number(rateRaw);
    if (!rateRaw || !Number.isFinite(baseRate) || baseRate <= 0) {
      return showError("Base rate must be a valid amount greater than 0.", rateRef.current);
    }

    const maxAdults = Number(adultsRaw);
    if (!adultsRaw || !Number.isFinite(maxAdults) || !Number.isInteger(maxAdults) || maxAdults < 1) {
      return showError("Maximum adults must be a whole number of at least 1.", adultsRef.current);
    }

    const maxChildren = Number(childrenRaw);
    if (childrenRaw === "" || !Number.isFinite(maxChildren) || !Number.isInteger(maxChildren) || maxChildren < 0) {
      return showError("Maximum children must be a whole number of 0 or more.", childrenRef.current);
    }

    const payload = {
      hotelId,
      name,
      code,
      roomAreaSqft,
      beddingConfiguration: bedding,
      baseRate,
      maxAdults,
      maxChildren,
      status,
    };

    setIsSaving(true);
    try {
      if (isEditMode && editingId) {
        await apiJson<{ category: RoomCategoryDto }>(`/api/room-categories/${encodeURIComponent(editingId)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        await apiJson<{ category: RoomCategoryDto }>("/api/room-categories", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }

      showToast(isEditMode ? "Room category updated successfully." : "Room category created successfully.");
      redirectTimerRef.current = setTimeout(() => {
        router.push("/dashboard/room-categories");
      }, 600);
    } catch (err: unknown) {
      setIsSaving(false);
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/login");
        return;
      }
      const message = err instanceof Error ? err.message : "Failed to save room category.";
      const focusTarget =
        err instanceof ApiRequestError && err.code === "DUPLICATE_CATEGORY_CODE" ? codeRef.current : undefined;
      showError(message, focusTarget);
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

  return (
    <div className="min-h-screen flex bg-surface overflow-x-hidden">
      {mobileSidebarOpen ? (
        <div
          id="mobile-sidebar-backdrop"
          onClick={() => setMobileSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-on-surface/40 lg:hidden"
        />
      ) : null}

      {/* Fixed Left Sidebar (260px on desktop, slide-over drawer on mobile) */}
      <aside
        id="app-sidebar"
        className={`fixed inset-y-0 left-0 z-40 w-[260px] shrink-0 bg-surface-card border-r border-border min-h-screen flex flex-col transform transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileSidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-16 px-gutter-xl flex items-center justify-between border-b border-border shrink-0">
          <Link
            href="/dashboard"
            prefetch={false}
            className="flex items-center gap-gutter-sm rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            <span data-design-text-token="section-heading" className="font-section text-section-heading tracking-tight text-on-surface">
              VCONVENTION
            </span>
          </Link>
          <button
            id="mobile-sidebar-close"
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileSidebarOpen(false)}
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-control text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        <nav aria-label="Main Navigation" className="flex-1 overflow-y-auto px-gutter-md py-gutter-lg flex flex-col gap-gutter-xs">
          <div className="nav-group" data-open={openGroups.dashboard ? "true" : "false"}>
            <button
              type="button"
              onClick={() => setOpenGroups((p) => ({ ...p, dashboard: !p.dashboard }))}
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
                <span data-design-text-token="label-md" className="font-label text-label-md">Dashboard</span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {openGroups.dashboard ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
              </svg>
            </button>
            <div className={`nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs ${openGroups.dashboard ? "" : "hidden"}`}>
              <Link href="/dashboard" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm">Overview Dashboard</span>
              </Link>
            </div>
          </div>

          <div className="nav-group" data-open={openGroups["hotel-management"] ? "true" : "false"}>
            <button
              type="button"
              onClick={() => setOpenGroups((p) => ({ ...p, "hotel-management": !p["hotel-management"] }))}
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
                <span data-design-text-token="label-md" className="font-label text-label-md">Hotel Management</span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {openGroups["hotel-management"] ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
              </svg>
            </button>
            <div className={`nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs ${openGroups["hotel-management"] ? "" : "hidden"}`}>
              <Link href="/dashboard/hotels-organisations" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm">Hotels / Organisations</span>
              </Link>
              <Link href="/dashboard/room-categories" className="flex items-center px-gutter-md py-gutter-sm rounded-control bg-primary-container text-primary">
                <span data-design-text-token="label-md" className="font-label text-label-md whitespace-nowrap">Room Categories</span>
              </Link>
              <Link href="/dashboard/room-pricing" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm">Room Pricing</span>
              </Link>
              <Link href="/dashboard/room-inventory" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm">Room Inventory</span>
              </Link>
              <Link href="/dashboard/room-availability" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm">Room Availability</span>
              </Link>
              <Link href="/dashboard/room-assets-amenities" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm">Room Assets &amp; Amenities</span>
              </Link>
              <Link href="/dashboard/service-manager-assignments" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm">Service Manager Assignments</span>
              </Link>
            </div>
          </div>

          {[
            { label: "Reservations", icon: <><path d="M8 2v4" /><path d="M16 2v4" /><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M3 10h18" /></> },
            { label: "Channel Partners / OTA", icon: <><circle cx="12" cy="12" r="10" /><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" /><path d="M2 12h20" /></> },
            { label: "Room Operations", icon: <><rect width="8" height="4" x="8" y="2" rx="1" ry="1" /><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><path d="m9 14 2 2 4-4" /></> },
            { label: "Payments & Billing", icon: <><rect width="20" height="14" x="2" y="5" rx="2" /><line x1="2" x2="22" y1="10" y2="10" /></> },
            { label: "Users & Access", icon: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></> },
            { label: "Reports & Analytics", icon: <><path d="M3 3v18h18" /><path d="M18 17V9" /><path d="M13 17V5" /><path d="M8 17v-3" /></> },
          ].map((item) => (
            <div key={item.label} className="nav-group" data-open="false">
              <button type="button" className="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted" aria-expanded="false">
                <span className="flex items-center gap-gutter-md">
                  <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {item.icon}
                  </svg>
                  <span data-design-text-token="label-md" className="font-label text-label-md">{item.label}</span>
                </span>
                <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </button>
            </div>
          ))}

          <Link
            href="/dashboard/branding"
            prefetch={false}
            className="w-full flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 transition-colors duration-state-change ease-state-change"
          >
            <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
              <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
              <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
              <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
              <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
            </svg>
            <span data-design-text-token="label-md" className="font-label text-label-md">Branding</span>
          </Link>

          <div className="nav-group" data-open="false">
            <button type="button" className="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted" aria-expanded="false">
              <span className="flex items-center gap-gutter-md">
                <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                <span data-design-text-token="label-md" className="font-label text-label-md">Settings</span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </button>
          </div>
        </nav>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Minimal Top Navigation Bar */}
        <header className="h-16 bg-surface-card border-b border-border px-gutter-lg sm:px-gutter-xl flex items-center justify-between lg:justify-end gap-gutter-md sticky top-0 z-20">
          <div className="flex items-center gap-gutter-sm lg:hidden">
            <button
              id="mobile-menu-btn"
              type="button"
              aria-label="Open navigation menu"
              aria-expanded={mobileSidebarOpen}
              aria-controls="app-sidebar"
              onClick={() => setMobileSidebarOpen(true)}
              className="inline-flex items-center justify-center w-10 h-10 rounded-control bg-surface-card text-on-surface border border-border hover:bg-surface-muted"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="4" x2="20" y1="12" y2="12" />
                <line x1="4" x2="20" y1="6" y2="6" />
                <line x1="4" x2="20" y1="18" y2="18" />
              </svg>
            </button>
            <span data-design-text-token="section-heading" className="font-section text-section-heading tracking-tight text-on-surface">
              VCONVENTION
            </span>
          </div>

          <div className="flex items-center gap-gutter-md">
            <div className="relative" id="notification-wrapper" ref={notifRef}>
              <button
                id="notification-btn"
                data-component-id="button-icon"
                data-component-type="button"
                data-component-variant="icon"
                type="button"
                aria-label="Notifications"
                aria-expanded={notifOpen}
                aria-controls="notification-dropdown"
                onClick={() => {
                  setProfileOpen(false);
                  setNotifOpen((p) => !p);
                }}
                className="relative inline-flex items-center justify-center w-10 h-10 rounded-control bg-surface-card text-on-surface-muted hover:bg-surface-muted hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                  <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                </svg>
                <span data-component-id="badge-numeric" data-component-type="badge" data-component-variant="numeric" aria-hidden="true" className="absolute top-1.5 right-1.5 inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-primary text-on-primary font-supporting text-[10px] font-medium leading-none">
                  4
                </span>
              </button>
              <div id="notification-dropdown" hidden={!notifOpen} className="absolute right-0 mt-gutter-sm w-[calc(100vw-2rem)] sm:w-80 bg-surface-card border border-border rounded-card shadow-sm z-30 overflow-hidden">
                <div className="px-gutter-lg py-gutter-md border-b border-border flex items-center justify-between">
                  <span data-design-text-token="card-title" className="font-body text-card-title text-on-surface">Notifications</span>
                  <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm text-primary">4 unread</span>
                </div>
                <ul className="divide-y divide-border">
                  <li className="px-gutter-lg py-gutter-md hover:bg-surface">
                    <p data-design-text-token="label-md" className="font-label text-label-md text-on-surface">New Booking #VC-9486</p>
                    <p data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">V Convention Suite booked • 4m ago</p>
                  </li>
                </ul>
              </div>
            </div>

            <div className="relative" id="profile-wrapper" ref={profileRef}>
              <button
                id="profile-btn"
                type="button"
                aria-label="User profile menu"
                aria-expanded={profileOpen}
                aria-controls="profile-dropdown"
                onClick={() => {
                  setNotifOpen(false);
                  setProfileOpen((p) => !p);
                }}
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-primary-container text-primary border border-border hover:border-primary/40"
              >
                <span data-design-text-token="label-md" className="font-label text-label-md">SA</span>
              </button>
              <div id="profile-dropdown" hidden={!profileOpen} className="absolute right-0 mt-gutter-sm w-48 bg-surface-card border border-border rounded-card shadow-sm py-gutter-xs z-30">
                <a href="#edit-profile" className="flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm text-on-surface hover:bg-surface-muted">
                  <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="18" cy="15" r="3" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M10 15H6a4 4 0 0 0-4 4v2" />
                  </svg>
                  <span data-design-text-token="body-md" className="font-body text-body-md">Edit Profile</span>
                </a>
                <div className="my-gutter-xs border-t border-border" />
                <a href="#logout" onClick={handleLogout} className="flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm text-on-error-container hover:bg-error-container">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                    <polyline points="16 17 21 12 16 7" />
                    <line x1="21" x2="9" y1="12" y2="12" />
                  </svg>
                  <span data-design-text-token="body-md" className="font-body text-body-md">Logout</span>
                </a>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg sm:gap-gutter-xl w-full">
          {/* Back Link & Page Header */}
          <div className="flex flex-col gap-gutter-md">
            <Link href="/dashboard/room-categories" className="inline-flex items-center gap-gutter-xs text-on-surface-muted hover:text-primary w-fit">
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m12 19-7-7 7-7" />
                <path d="M19 12H5" />
              </svg>
              <span data-design-text-token="label-md" className="font-label text-label-md">Back to Room Categories</span>
            </Link>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <h1 id="page-heading" data-design-text-token="page-title" className="font-title text-page-title text-on-surface">
                  {isEditMode ? "Edit Room Category" : "Add Room Category"}
                </h1>
                <p data-design-text-token="body-md" className="font-body text-body-md text-on-surface-muted">
                  Define category identity, occupancy limits, base tariff, and linked amenities for V Convention.
                </p>
              </div>
              {isEditMode ? (
                <div className="inline-flex items-center p-1 rounded-control bg-surface-muted border border-border w-full sm:w-auto sm:self-start">
                  <button
                    id="mode-edit-tab"
                    type="button"
                    onClick={() => loadEditCategory(editingId || queryId || "")}
                    className={ACTIVE_TAB_CLASS}
                  >
                    <span data-design-text-token="label-md">
                      {editingLabelName ? `Edit: ${editingLabelName}` : "Edit Category"}
                    </span>
                  </button>
                  <button
                    id="mode-add-tab"
                    type="button"
                    onClick={applyAddMode}
                    className={INACTIVE_TAB_CLASS}
                  >
                    <span data-design-text-token="label-md">New Category</span>
                  </button>
                </div>
              ) : null}
            </div>
          </div>

          {/* Form Card */}
          <form id="room-category-form" noValidate onSubmit={handleSubmit} className="bg-surface-card border border-border rounded-card p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-xl">
            {errorBanner ? (
              <div id="form-error-banner" role="alert" className="rounded-control px-gutter-md py-gutter-sm bg-error-container text-on-error-container border border-error/30 font-supporting text-supporting-sm">
                {errorBanner}
              </div>
            ) : null}

            {/* Section 1: Basic Details */}
            <section className="flex flex-col gap-gutter-lg">
              <div className="pb-gutter-md border-b border-border flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h2 data-design-text-token="section-heading" className="font-section text-section-heading text-on-surface">Category Identity</h2>
                  <p data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                    Property-level classification shown across reservations and OTA channels.
                  </p>
                </div>
                <span
                  id="category-status-badge"
                  className={`inline-flex items-center px-2.5 py-1 rounded-full font-supporting text-supporting-sm ${
                    form.isActive
                      ? "bg-success-container text-on-success-container"
                      : "bg-surface-muted text-on-surface-muted"
                  }`}
                >
                  <span data-design-text-token="supporting-sm">{form.isActive ? "Active" : "Inactive"}</span>
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="cat-property" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">Property</label>
                  <div className="relative">
                    <select
                      ref={propertyRef}
                      id="cat-property"
                      aria-expanded={dropdownExpanded}
                      value={form.hotelId}
                      onMouseDown={() => setDropdownExpanded((p) => !p)}
                      onKeyDown={(e) => {
                        if (["ArrowDown", "ArrowUp", " ", "Enter"].includes(e.key)) setDropdownExpanded(true);
                        else if (e.key === "Escape" || e.key === "Tab") setDropdownExpanded(false);
                      }}
                      onChange={(e) => {
                        setDropdownExpanded(false);
                        const val = e.target.value;
                        setForm((p) => {
                          if (!isEditMode && !codeManuallyEdited && p.name.trim()) {
                            return { ...p, hotelId: val, code: nextAutoCategoryCode(val, existingCategories) };
                          }
                          return { ...p, hotelId: val };
                        });
                      }}
                      onBlur={() => setDropdownExpanded(false)}
                      style={{ backgroundImage: "none" }}
                      className="appearance-none w-full h-10 pl-gutter-md pr-10 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                    >
                      {hotels.map((hotel) => (
                        <option key={hotel.id} value={hotel.id}>
                          {hotel.name}
                        </option>
                      ))}
                    </select>
                    <svg className={`w-4 h-4 text-on-surface-muted pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 transition-transform duration-state-change ${dropdownExpanded ? "rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="cat-name" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">Category Name</label>
                  <input
                    ref={nameRef}
                    id="cat-name"
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setForm((p) => {
                        if (!isEditMode && !codeManuallyEdited) {
                          if (!nextName.trim()) {
                            return { ...p, name: nextName, code: "" };
                          }
                          return {
                            ...p,
                            name: nextName,
                            code: nextAutoCategoryCode(p.hotelId, existingCategories),
                          };
                        }
                        return { ...p, name: nextName };
                      });
                    }}
                    placeholder="Enter category name"
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="cat-code" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">Category Code</label>
                  <input
                    ref={codeRef}
                    id="cat-code"
                    type="text"
                    required
                    value={form.code}
                    onChange={(e) => {
                      setCodeManuallyEdited(true);
                      setForm((p) => ({ ...p, code: e.target.value }));
                    }}
                    placeholder="Auto-generated e.g. CAT_01"
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="cat-area" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">Room Area (sq ft)</label>
                  <input
                    ref={areaRef}
                    id="cat-area"
                    type="number"
                    min={1}
                    step={1}
                    required
                    value={form.roomAreaSqft}
                    onChange={(e) => setForm((p) => ({ ...p, roomAreaSqft: e.target.value }))}
                    placeholder="Enter room area in sq. ft."
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div className="flex flex-col gap-1.5 md:col-span-2">
                  <label htmlFor="cat-bedding" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">Bedding Configuration</label>
                  <input
                    ref={beddingRef}
                    id="cat-bedding"
                    type="text"
                    required
                    value={form.beddingConfiguration}
                    onChange={(e) => setForm((p) => ({ ...p, beddingConfiguration: e.target.value }))}
                    placeholder="Enter bedding configuration"
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              </div>
            </section>

            {/* Section 2: Pricing & Occupancy */}
            <section className="flex flex-col gap-gutter-lg pt-gutter-md border-t border-border">
              <div>
                <h2 data-design-text-token="section-heading" className="font-section text-section-heading text-on-surface">Tariff &amp; Occupancy</h2>
                <p data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">Default rack rate and guest capacity limits.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="cat-rate" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">Base Rate (₹ / Night)</label>
                  <input
                    ref={rateRef}
                    id="cat-rate"
                    type="number"
                    min={1}
                    step="any"
                    required
                    value={form.baseRate}
                    onChange={(e) => setForm((p) => ({ ...p, baseRate: e.target.value }))}
                    placeholder="Enter price per night"
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="cat-adults" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">Max Adults</label>
                  <input
                    ref={adultsRef}
                    id="cat-adults"
                    type="number"
                    min={1}
                    step={1}
                    required
                    value={form.maxAdults}
                    onChange={(e) => setForm((p) => ({ ...p, maxAdults: e.target.value }))}
                    placeholder="Enter maximum adults"
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="cat-children" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">Max Children</label>
                  <input
                    ref={childrenRef}
                    id="cat-children"
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={form.maxChildren}
                    onChange={(e) => setForm((p) => ({ ...p, maxChildren: e.target.value }))}
                    placeholder="Enter maximum children"
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              </div>
            </section>

            {/* Form Footer */}
            <footer className="pt-gutter-lg border-t border-border flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-gutter-md">
              <Link
                href="/dashboard/room-categories"
                className="w-full sm:w-auto inline-flex items-center justify-center h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
              >
                <span data-design-text-token="label-md">Cancel</span>
              </Link>
              <button
                type="submit"
                disabled={isSaving}
                className={`w-full sm:w-auto inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md ${
                  isSaving ? "opacity-60 cursor-not-allowed" : ""
                }`}
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                <span data-design-text-token="label-md">{isSaving ? "Saving..." : "Save Category"}</span>
              </button>
            </footer>
          </form>
        </main>
      </div>

      {/* Top Toast */}
      {toast ? (
        <div
          id="vc-preview-toast"
          role="status"
          className={`fixed top-5 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-50 px-gutter-lg py-gutter-md rounded-control font-label text-label-md shadow-lg border ${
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

function AddEditRoomCategoryBoundary() {
  const searchParams = useSearchParams();
  const queryMode = (searchParams.get("mode") ?? "").toLowerCase();
  const queryId = searchParams.get("id") ?? "";
  const queryHotelId = searchParams.get("hotelId") ?? "";
  const initialEditRequested = queryMode === "edit" || Boolean(queryId);

  return (
    <AddEditRoomCategoryInner
      key={`${initialEditRequested ? "edit" : "add"}:${queryId}:${queryHotelId}`}
      queryId={queryId}
      queryHotelId={queryHotelId}
      initialEditRequested={initialEditRequested}
    />
  );
}

export default function AddEditRoomCategoryPage() {
  return (
    <Suspense fallback={null}>
      <AddEditRoomCategoryBoundary />
    </Suspense>
  );
}
