"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pagination } from "@/components/ui/pagination";

type HotelOptionDto = {
  id: string;
  name: string;
  code: string;
  status: "active" | "inactive";
};

type RoomCategoryDto = {
  id: string;
  hotelId: string;
  hotelName: string;
  name: string;
  code: string;
  totalRooms: number;
  status: "active" | "inactive";
};

type RoomRatePlanDto = {
  id: string;
  hotelId: string;
  hotelName: string;
  roomCategoryId: string;
  categoryName: string;
  categoryCode: string;
  totalRooms: number;
  planName: string;
  weekdayRate: number;
  weekendRate: number;
  corporateRate: number;
  extraAdultCharge: number;
  defaultMealPlan: "cp" | "ep" | "map";
  effectiveFrom: string;
  effectiveUntil: string;
  status: "active" | "inactive";
  createdAt: string;
  updatedAt: string;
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

const TOAST_FLASH_KEY = "vconvention.roomPricing.flashToast";

async function apiJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: "same-origin", cache: "no-store", ...options });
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

function formatRateValue(amount: number): string {
  const num = Number(amount);
  if (!Number.isFinite(num)) return "0";
  return num.toLocaleString("en-IN");
}

/* Day-Wise rate calculation commented out per request (keep for future re-enable)
function calculateRateForDays(amount: number, days: number): number {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * days * 100) / 100;
}
*/

function pickDefaultPropertyId(options: Array<{ id: string; name: string }>): string {
  if (options.length === 0) return "";
  const preferred = options.find((opt) => {
    const normalizedName = opt.name.toLowerCase().replace(/[^a-z0-9]/g, "");
    return normalizedName.includes("vconvention") || opt.id === "VCH-DEMO";
  });
  return (preferred ?? options[0]!).id;
}

export default function RoomPricingPage() {
  const router = useRouter();
  const [hotels, setHotels] = useState<HotelOptionDto[]>([]);
  const [categories, setCategories] = useState<RoomCategoryDto[]>([]);
  const [ratePlans, setRatePlans] = useState<RoomRatePlanDto[]>([]);
  const [loaded, setLoaded] = useState(false);

  // Filters (Property, Category, Status; Day-Wise filter commented out)
  const [filterProperty, setFilterProperty] = useState("");
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  // const [dayFilter, setDayFilter] = useState<"1" | "2" | "3" | "5" | "7" | "custom">("1");
  // const [customDays, setCustomDays] = useState("2");
  const [openDropdown, setOpenDropdown] = useState<"property" | "category" | "status" /* | "days" */ | null>(null);

  const [confirmTarget, setConfirmTarget] = useState<RoomRatePlanDto | null>(null);
  const [isToggling, setIsToggling] = useState(false);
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

  const showToast = useCallback((message: string, isError = false) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, isError });
    toastTimerRef.current = setTimeout(() => setToast(null), 3500);
  }, []);

  const loadWorkspace = useCallback(async () => {
    const [hotelsRes, categoriesRes, pricingRes] = await Promise.all([
      apiJson<{ hotels: HotelOptionDto[] }>("/api/hotels?status=active"),
      apiJson<{ categories: RoomCategoryDto[] }>("/api/room-categories"),
      apiJson<{ ratePlans: RoomRatePlanDto[] }>("/api/room-pricing"),
    ]);
    setHotels(hotelsRes.hotels ?? []);
    setCategories(categoriesRes.categories ?? []);
    setRatePlans(pricingRes.ratePlans ?? []);
    setLoaded(true);
  }, []);

  useEffect(() => {
    document.title = "Room Pricing — VCONVENTION Super Admin";
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve()
      .then(() => (active ? loadWorkspace() : undefined))
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof ApiRequestError && err.status === 401) {
          router.replace("/login");
          return;
        }
        const message = err instanceof Error ? err.message : "Failed to load room pricing data.";
        showToast(message, true);
      });

    let flashTimer: ReturnType<typeof setTimeout> | null = null;
    try {
      const flash = window.sessionStorage.getItem(TOAST_FLASH_KEY);
      if (flash) {
        flashTimer = setTimeout(() => {
          if (!active) return;
          try {
            window.sessionStorage.removeItem(TOAST_FLASH_KEY);
          } catch {
            // Ignore sessionStorage errors.
          }
          showToast(flash);
        }, 0);
      }
    } catch {
      // Ignore sessionStorage errors.
    }

    return () => {
      active = false;
      if (flashTimer) clearTimeout(flashTimer);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [loadWorkspace, router, showToast]);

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
        if (confirmTarget && !isToggling) setConfirmTarget(null);
      }
    }
    document.addEventListener("click", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("click", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [confirmTarget, isToggling]);

  const propertyOptions = useMemo(() => {
    const byId = new Map<string, { id: string; name: string }>();
    for (const h of hotels) {
      if (h.id && !byId.has(h.id)) byId.set(h.id, { id: h.id, name: h.name });
    }
    for (const p of ratePlans) {
      if (p.hotelId && !byId.has(p.hotelId)) byId.set(p.hotelId, { id: p.hotelId, name: p.hotelName });
    }
    return Array.from(byId.values());
  }, [hotels, ratePlans]);

  const defaultPropertyId = useMemo(() => pickDefaultPropertyId(propertyOptions), [propertyOptions]);

  const activePropertyId = useMemo(() => {
    if (filterProperty && propertyOptions.some((hotel) => hotel.id === filterProperty)) {
      return filterProperty;
    }
    return defaultPropertyId;
  }, [filterProperty, propertyOptions, defaultPropertyId]);

  const categoryOptions = useMemo(() => {
    return categories.filter((c) => !activePropertyId || c.hotelId === activePropertyId);
  }, [categories, activePropertyId]);

  const propertyPlans = useMemo(() => {
    return ratePlans.filter((plan) => !activePropertyId || plan.hotelId === activePropertyId);
  }, [ratePlans, activePropertyId]);

  const filteredPlans = useMemo(() => {
    return propertyPlans.filter((plan) => {
      if (filterCategory !== "all" && plan.roomCategoryId !== filterCategory) return false;
      if (filterStatus !== "all" && plan.status !== filterStatus) return false;
      return true;
    });
  }, [propertyPlans, filterCategory, filterStatus]);

  const totalPages = Math.max(1, Math.ceil(filteredPlans.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedPlans = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredPlans.slice(start, start + pageSize);
  }, [filteredPlans, safePage, pageSize]);

  /* Day-Wise effectiveDays calculation commented out per request
  const effectiveDays = useMemo(() => {
    if (dayFilter !== "custom") {
      const parsed = Number.parseInt(dayFilter, 10);
      return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
    }
    const parsed = Number.parseInt(customDays, 10);
    if (!Number.isFinite(parsed) || parsed < 1) return 1;
    return Math.min(365, parsed);
  }, [dayFilter, customDays]);
  */

  const hasActiveFilter =
    (defaultPropertyId !== "" && activePropertyId !== defaultPropertyId) ||
    filterCategory !== "all" ||
    filterStatus !== "all";
    // || dayFilter !== "1";

  function resetFilters() {
    setFilterProperty(defaultPropertyId);
    setFilterCategory("all");
    setFilterStatus("all");
    setPage(1);
    // setDayFilter("1");
    // setCustomDays("2");
  }

  async function handleConfirmToggle() {
    if (!confirmTarget || isToggling) return;
    const disabling = confirmTarget.status !== "inactive";
    const nextStatus = disabling ? "inactive" : "active";
    setIsToggling(true);

    try {
      await apiJson<{ ratePlan: RoomRatePlanDto }>(`/api/room-pricing/${encodeURIComponent(confirmTarget.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      await loadWorkspace();
      setConfirmTarget(null);
      showToast(disabling ? "Rate plan disabled successfully." : "Rate plan enabled successfully.");
    } catch (err: unknown) {
      setConfirmTarget(null);
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/login");
        return;
      }
      const message = err instanceof Error ? err.message : "Failed to update rate plan status.";
      showToast(message, true);
    } finally {
      setIsToggling(false);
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

  const disablingTarget = confirmTarget ? confirmTarget.status !== "inactive" : true;
  const addHref =
    activePropertyId
      ? `/dashboard/add-edit-rate-plan?mode=add&hotelId=${encodeURIComponent(activePropertyId)}`
      : "/dashboard/add-edit-rate-plan?mode=add";

  return (
    <div className="min-h-screen flex bg-surface overflow-x-hidden">
      {mobileSidebarOpen ? (
        <div
          id="mobile-sidebar-backdrop"
          onClick={() => setMobileSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-on-surface/40 lg:hidden"
        />
      ) : null}

      {/* Fixed Left Sidebar (260px on desktop, drawer on mobile) */}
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
              <Link href="/dashboard/room-categories" className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm">Room Categories</span>
              </Link>
              <Link href="/dashboard/room-pricing" className="flex items-center px-gutter-md py-gutter-sm rounded-control bg-primary-container text-primary">
                <span data-design-text-token="label-md" className="font-label text-label-md">Room Pricing</span>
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

          <div className="nav-group" data-open={openGroups.reservations ? "true" : "false"}>
            <button
              type="button"
              onClick={() => setOpenGroups((p) => ({ ...p, reservations: !p.reservations }))}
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
                <span data-design-text-token="label-md" className="font-label text-label-md">Reservations</span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {openGroups.reservations ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
              </svg>
            </button>
            <div className={`nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs ${openGroups.reservations ? "" : "hidden"}`}>
              <Link href="/dashboard/all-reservations" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm">All Reservations</span>
              </Link>
              <Link href="/dashboard/availability-calendar" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm">Availability Calendar</span>
              </Link>
              <Link href="/dashboard/walk-in-booking" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm">Walk-In Booking</span>
              </Link>
            </div>
          </div>

          <div className="nav-group" data-open={openGroups.ota ? "true" : "false"}>
            <button
              type="button"
              onClick={() => setOpenGroups((p) => ({ ...p, ota: !p.ota }))}
              className="nav-group-toggle w-full flex items-center justify-between px-gutter-md py-gutter-sm rounded-control text-on-surface hover:bg-surface-muted"
              aria-expanded={openGroups.ota}
            >
              <span className="flex items-center gap-gutter-md">
                <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
                  <path d="M2 12h20" />
                </svg>
                <span data-design-text-token="label-md" className="font-label text-label-md">Channel Partners / OTA</span>
              </span>
              <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {openGroups.ota ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
              </svg>
            </button>
            <div className={`nav-group-items mt-gutter-xs pl-7 flex flex-col gap-gutter-xs ${openGroups.ota ? "" : "hidden"}`}>
              <Link href="/dashboard/channel-connections" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm">Channel Connections</span>
              </Link>
              <Link href="/dashboard/ota-reservations" prefetch={false} className="flex items-center px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface hover:bg-surface-muted">
                <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm">OTA Reservations</span>
              </Link>
            </div>
          </div>

          {[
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
                className="relative inline-flex items-center justify-center w-10 h-10 rounded-control bg-surface-card text-on-surface-muted hover:bg-surface-muted hover:text-on-surface"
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
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-primary-container text-primary border border-border"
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
        <main className="flex-1 p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg sm:gap-gutter-xl">
          {/* Page Header (Preserved exact buttons: Add Seasonal Rule + Save & Sync Rates) */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <h1 data-design-text-token="page-title" className="font-title text-page-title text-on-surface">
                Room Pricing
              </h1>
              <p data-design-text-token="body-md" className="font-body text-body-md text-on-surface-muted">
                Manage base tariffs, weekend rates, corporate plans, and extra guest charges for V Convention.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-gutter-md">
              <Link
                href={addHref}
                prefetch={false}
                data-component-id="button-secondary"
                data-component-type="button"
                data-component-variant="secondary"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-surface-card text-on-surface border border-border hover:bg-surface-muted"
              >
                <svg className="w-4 h-4 text-on-surface-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect width="18" height="18" x="3" y="4" rx="2" />
                  <path d="M16 2v4" />
                  <path d="M8 2v4" />
                  <path d="M3 10h18" />
                  <path d="M17 14h-6" />
                  <path d="M13 18H7" />
                </svg>
                <span data-design-text-token="label-md" className="font-label text-label-md">Add Seasonal Rule</span>
              </Link>
              <button
                data-component-id="button-primary"
                data-component-type="button"
                data-component-variant="primary"
                type="button"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover"
              >
                <span data-design-text-token="label-md" className="font-label text-label-md">Save &amp; Sync Rates</span>
              </button>
            </div>
          </div>

          {/* Filters Bar (same layout & one-line alignment as Room Categories page, excluding Price filter) */}
          <section aria-label="Room Pricing Filters" className="bg-surface-card border border-border rounded-card px-gutter-lg py-gutter-md sm:px-gutter-xl sm:py-gutter-lg flex flex-col sm:flex-row sm:flex-wrap lg:flex-nowrap sm:items-center justify-between gap-gutter-sm sm:gap-gutter-md">
            <div className="grid grid-cols-1 sm:flex sm:flex-wrap lg:flex-nowrap items-center gap-gutter-sm w-full lg:w-auto min-w-0">
              {[
                {
                  key: "property" as const,
                  id: "filter-property",
                  ariaLabel: "Filter by Property",
                  value: activePropertyId,
                  onValueChange: (val: string) => {
                    setFilterProperty(val);
                    setFilterCategory("all");
                    setPage(1);
                  },
                  options:
                    propertyOptions.length === 0
                      ? [{ value: "", label: "Loading..." }]
                      : propertyOptions.map((hotel) => ({ value: hotel.id, label: hotel.name })),
                },
                {
                  key: "category" as const,
                  id: "filter-category",
                  ariaLabel: "Filter by Category",
                  value: filterCategory,
                  onValueChange: (val: string) => {
                    setFilterCategory(val);
                    setPage(1);
                  },
                  options: [
                    { value: "all", label: "All Categories" },
                    ...categoryOptions.map((cat) => ({ value: cat.id, label: `${cat.name} (${cat.code})` })),
                  ],
                },
                {
                  key: "status" as const,
                  id: "filter-status",
                  ariaLabel: "Filter by Status",
                  value: filterStatus,
                  onValueChange: (val: string) => {
                    setFilterStatus(val);
                    setPage(1);
                  },
                  options: [
                    { value: "all", label: "All Statuses" },
                    { value: "active", label: "Enabled (Active)" },
                    { value: "inactive", label: "Disabled (Inactive)" },
                  ],
                },
                /* Day-Wise Filter commented out per request
                {
                  key: "days" as const,
                  id: "filter-days",
                  ariaLabel: "Filter by Days",
                  value: dayFilter,
                  onValueChange: (val: string) =>
                    setDayFilter(val as "1" | "2" | "3" | "5" | "7" | "custom"),
                  options: [
                    { value: "1", label: "1 Day" },
                    { value: "2", label: "2 Days" },
                    { value: "3", label: "3 Days" },
                    { value: "5", label: "5 Days" },
                    { value: "7", label: "7 Days" },
                    { value: "custom", label: "Custom Days" },
                  ],
                },
                */
              ].map((filter) => (
                <div
                  key={filter.id}
                  className={
                    filter.key === "property"
                      ? "relative inline-flex items-center w-full sm:w-auto shrink-0"
                      : "relative inline-flex items-center w-full sm:w-auto min-w-0"
                  }
                >
                  <select
                    id={filter.id}
                    aria-label={filter.ariaLabel}
                    aria-expanded={openDropdown === filter.key}
                    value={filter.value}
                    onMouseDown={() => setOpenDropdown((p) => (p === filter.key ? null : filter.key))}
                    onKeyDown={(e) => {
                      if (["ArrowDown", "ArrowUp", " ", "Enter"].includes(e.key)) setOpenDropdown(filter.key);
                      else if (e.key === "Escape" || e.key === "Tab") setOpenDropdown(null);
                    }}
                    onChange={(e) => {
                      setOpenDropdown(null);
                      filter.onValueChange(e.target.value);
                    }}
                    onBlur={() => setOpenDropdown(null)}
                    style={{ backgroundImage: "none" }}
                    className={`appearance-none w-full sm:w-auto ${
                      filter.key === "property"
                        ? ""
                        : "sm:max-w-[145px] xl:max-w-[175px] truncate "
                    }h-10 pl-3 pr-8 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer`}
                  >
                    {filter.options.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <svg className={`w-4 h-4 text-on-surface-muted pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 transition-transform duration-state-change ${openDropdown === filter.key ? "rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </div>
              ))}
              {/* Day-Wise custom days input commented out per request
              {dayFilter === "custom" ? (
                <div className="inline-flex items-center gap-1.5 w-full sm:w-auto shrink-0">
                  <input
                    id="filter-custom-days"
                    type="number"
                    min={1}
                    max={365}
                    step={1}
                    aria-label="Custom number of days"
                    value={customDays}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === "") {
                        setCustomDays("");
                        return;
                      }
                      const parsed = Number.parseInt(raw, 10);
                      if (!Number.isFinite(parsed)) return;
                      setCustomDays(String(Math.min(365, Math.max(1, parsed))));
                    }}
                    onBlur={() => {
                      const parsed = Number.parseInt(customDays, 10);
                      if (!Number.isFinite(parsed) || parsed < 1) {
                        setCustomDays("1");
                      }
                    }}
                    className="w-20 h-10 px-2.5 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                  <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm text-on-surface-muted whitespace-nowrap">
                    {effectiveDays === 1 ? "Day" : "Days"}
                  </span>
                </div>
              ) : null}
              */}
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-end sm:ml-auto shrink-0 gap-gutter-sm sm:gap-gutter-md w-full sm:w-auto">
              <span id="filter-count" data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm text-on-surface-muted whitespace-nowrap">
                {loaded ? `Showing ${filteredPlans.length} of ${propertyPlans.length} rate plans` : ""}
              </span>
              {hasActiveFilter ? (
                <button
                  id="filter-reset-btn"
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center justify-center shrink-0 whitespace-nowrap h-9 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
                >
                  Reset Filters
                </button>
              ) : null}
            </div>
          </section>

          {/* Category Rate Matrix Table (Existing Stitch layout + S.No column) */}
          <section aria-label="Room Pricing Matrix" className="bg-surface-card border border-border rounded-card overflow-hidden">
            <div className="p-gutter-lg sm:p-gutter-xl border-b border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
              <div>
                <h2 data-design-text-token="section-heading" className="font-section text-section-heading text-on-surface">
                  Category Rate Matrix (INR / Night)
                  {/* Day-Wise dynamic heading commented out per request:
                  {effectiveDays === 1
                    ? "Category Rate Matrix (INR / Night)"
                    : `Category Rate Matrix (INR / ${effectiveDays} Days)`}
                  */}
                </h2>
                <p data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm text-on-surface-muted">
                  Changes push automatically to Walk-In Desk and connected OTA channels.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface border-b border-border">
                  <tr>
                    <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                      <span data-design-text-token="label-md">S.No</span>
                    </th>
                    <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                      <span data-design-text-token="label-md">Room Category</span>
                    </th>
                    <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                      <span data-design-text-token="label-md">Standard / Rack (₹)</span>
                    </th>
                    <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                      <span data-design-text-token="label-md">Weekend Rate (₹)</span>
                    </th>
                    <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                      <span data-design-text-token="label-md">Corporate Rate (₹)</span>
                    </th>
                    <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                      <span data-design-text-token="label-md">Extra Adult (₹)</span>
                    </th>
                    <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap">
                      <span data-design-text-token="label-md">OTA Sync</span>
                    </th>
                    <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap text-right">
                      <span data-design-text-token="label-md">Action</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paginatedPlans.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-gutter-xl px-gutter-lg text-center font-body text-body-md text-on-surface-muted">
                        {loaded ? "No rate plans match the selected filters." : "Loading room pricing..."}
                      </td>
                    </tr>
                  ) : (
                    paginatedPlans.map((plan, index) => {
                      const isActive = plan.status !== "inactive";
                      return (
                        <tr key={plan.id} data-rate-plan-id={plan.id} className="hover:bg-surface">
                          <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                            {(safePage - 1) * pageSize + index + 1}
                          </td>
                          <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                            <p data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
                              {plan.categoryName}
                            </p>
                            <p data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm text-on-surface-muted">
                              {plan.totalRooms} Rooms • {plan.effectiveFrom} to {plan.effectiveUntil}
                            </p>
                          </td>
                          <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface tabular-nums whitespace-nowrap">
                            {/* ₹{formatRateValue(calculateRateForDays(plan.weekdayRate, effectiveDays))} */}
                            ₹{formatRateValue(plan.weekdayRate)}
                          </td>
                          <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface tabular-nums whitespace-nowrap">
                            {/* ₹{formatRateValue(calculateRateForDays(plan.weekendRate, effectiveDays))} */}
                            ₹{formatRateValue(plan.weekendRate)}
                          </td>
                          <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface tabular-nums whitespace-nowrap">
                            {/* ₹{formatRateValue(calculateRateForDays(plan.corporateRate, effectiveDays))} */}
                            ₹{formatRateValue(plan.corporateRate)}
                          </td>
                          <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface tabular-nums whitespace-nowrap">
                            {/* ₹{formatRateValue(calculateRateForDays(plan.extraAdultCharge, effectiveDays))} */}
                            ₹{formatRateValue(plan.extraAdultCharge)}
                          </td>
                          <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-full font-supporting text-supporting-sm ${
                                isActive
                                  ? "bg-success-container text-on-success-container"
                                  : "bg-surface-muted text-on-surface-muted"
                              }`}
                            >
                              <span data-design-text-token="supporting-sm">
                                {isActive ? "Synced" : "Disabled"}
                              </span>
                            </span>
                          </td>
                          <td className="py-gutter-md px-gutter-lg text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-gutter-xs">
                              <Link
                                href={`/dashboard/add-edit-rate-plan?mode=edit&id=${encodeURIComponent(plan.id)}`}
                                prefetch={false}
                                className="inline-flex items-center h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm"
                              >
                                Edit
                              </Link>
                              <button
                                type="button"
                                onClick={() => setConfirmTarget(plan)}
                                className={`h-8 px-gutter-md rounded-control border border-border bg-surface-card font-supporting text-supporting-sm ${
                                  isActive
                                    ? "text-on-error-container hover:bg-error-container"
                                    : "text-on-success-container hover:bg-success-container"
                                }`}
                              >
                                {isActive ? "Disable" : "Enable"}
                              </button>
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
              totalItems={filteredPlans.length}
              onPageChange={setPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              }}
              itemLabel="rate plans"
            />
          </section>
        </main>
      </div>

      {/* Confirmation Modal */}
      {confirmTarget ? (
        <div
          id="rp-confirm-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-gutter-lg"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rp-confirm-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isToggling) setConfirmTarget(null);
          }}
        >
          <div className="w-full max-w-md bg-surface-card border border-border rounded-card p-gutter-xl shadow-lg flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <h2 id="rp-confirm-title" data-design-text-token="section-heading" className="font-section text-section-heading text-on-surface">
                {disablingTarget ? "Disable Rate Plan" : "Enable Rate Plan"}
              </h2>
              <p data-design-text-token="body-md" className="font-body text-body-md text-on-surface-muted">
                {disablingTarget
                  ? `Are you sure you want to disable pricing for "${confirmTarget.categoryName}" (${confirmTarget.planName})?`
                  : `Are you sure you want to enable pricing for "${confirmTarget.categoryName}" (${confirmTarget.planName})?`}
              </p>
            </div>
            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-border">
              <button
                type="button"
                disabled={isToggling}
                onClick={() => setConfirmTarget(null)}
                className="h-9 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isToggling}
                onClick={handleConfirmToggle}
                className={`h-9 px-gutter-md rounded-control font-label text-label-md ${
                  disablingTarget
                    ? "bg-error text-on-primary hover:opacity-90"
                    : "bg-primary text-on-primary hover:bg-primary-hover"
                }`}
              >
                {isToggling ? "Updating..." : disablingTarget ? "Disable" : "Enable"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Top Toast */}
      {toast ? (
        <div
          id="rp-toast"
          role="status"
          aria-live="polite"
          className={`fixed top-5 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-50 px-gutter-lg py-gutter-md rounded-control border shadow-lg font-label text-label-md ${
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
