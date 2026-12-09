"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AdminSidebar } from "@/components/dashboard/admin-sidebar";
import { Pagination } from "@/components/ui/pagination";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Select } from "@/components/ui/select";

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
  defaultMealPlan: string;
  effectiveFrom: string;
  effectiveUntil: string;
  status: "active" | "inactive";
  createdAt: string;
  updatedAt: string;
};

type RateSnapshot = {
  weekdayRate: number | null;
  weekendRate: number | null;
  corporateRate: number | null;
  extraAdultCharge: number | null;
};

type RateHistoryEntryDto = {
  id: string;
  action: string;
  planName: string;
  updatedAt: string;
  updatedBy: string;
  previousRates: RateSnapshot | null;
  currentRates: RateSnapshot;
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

function formatHistoryRate(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(Number(amount))) {
    return "—";
  }
  return `₹${Number(amount).toLocaleString("en-IN")}`;
}

function formatHistoryDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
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

  const [confirmTarget, setConfirmTarget] = useState<RoomRatePlanDto | null>(null);
  const [isToggling, setIsToggling] = useState(false);
  const [historyTarget, setHistoryTarget] = useState<RoomRatePlanDto | null>(null);
  const [historyEntries, setHistoryEntries] = useState<RateHistoryEntryDto[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);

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
        if (historyTarget) setHistoryTarget(null);
      }
    }
    document.addEventListener("click", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("click", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [confirmTarget, historyTarget, isToggling]);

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

  const activePropertyName = useMemo(() => {
    const match = propertyOptions.find((hotel) => hotel.id === activePropertyId);
    return match?.name ?? "V Convention";
  }, [propertyOptions, activePropertyId]);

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

  async function handleOpenHistory(plan: RoomRatePlanDto) {
    setHistoryTarget(plan);
    setHistoryEntries([]);
    setHistoryError(null);
    setHistoryLoading(true);
    try {
      const data = await apiJson<{ ratePlan: RoomRatePlanDto; history: RateHistoryEntryDto[] }>(
        `/api/room-pricing/${encodeURIComponent(plan.id)}?history=true`,
      );
      setHistoryEntries(data.history ?? []);
    } catch (err: unknown) {
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setHistoryError(err instanceof Error ? err.message : "Failed to load rate history.");
    } finally {
      setHistoryLoading(false);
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
    <div className="min-h-screen flex bg-surface overflow-x-clip">
      <AdminSidebar
        activeHref="/dashboard/room-pricing"
        mobileOpen={mobileSidebarOpen}
        onMobileClose={() => setMobileSidebarOpen(false)}
      />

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
                {`Manage base tariffs, weekend rates, corporate plans, and extra guest charges for ${activePropertyName}.`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-gutter-md">
              <button
                type="button"
                onClick={() => router.push(addHref)}
                data-component-id="button-secondary"
                data-component-type="button"
                data-component-variant="secondary"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-surface-card text-on-surface border border-border hover:bg-surface-muted cursor-pointer"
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
              </button>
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
                <Select
                  key={filter.id}
                  id={filter.id}
                  aria-label={filter.ariaLabel}
                  value={filter.value}
                  onChange={(e) => filter.onValueChange(e.target.value)}
                  wrapperClassName={
                    filter.key === "property"
                      ? "relative inline-flex items-center w-full sm:w-auto shrink-0"
                      : "relative inline-flex items-center w-full sm:w-auto min-w-0"
                  }
                  className={`w-full sm:w-auto pl-3 pr-9 ${
                    filter.key === "property"
                      ? ""
                      : "sm:max-w-[145px] xl:max-w-[175px] truncate"
                  }`}
                  iconClassName="w-4 h-4 right-3"
                >
                  {filter.options.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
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
                      <span data-design-text-token="label-md">Weekday Rate (₹)</span>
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
                    <th scope="col" className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap text-center">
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
                          <td className="py-gutter-md px-gutter-lg text-center whitespace-nowrap">
                            <div className="inline-flex items-center justify-center gap-gutter-xs">
                              <PermissionGate
                                permission={[
                                  "hotels.update",
                                  "room_pricing.update",
                                  "room_categories.update",
                                ]}
                                hotelId={plan.hotelId}
                              >
                                <div className="inline-flex items-center justify-center gap-gutter-xs">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      router.push(
                                        `/dashboard/add-edit-rate-plan?mode=edit&id=${encodeURIComponent(plan.id)}`,
                                      )
                                    }
                                    className="inline-flex items-center h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm cursor-pointer"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmTarget(plan)}
                                    className={`h-8 px-gutter-md rounded-control border border-border bg-surface-card font-supporting text-supporting-sm cursor-pointer ${
                                      isActive
                                        ? "text-on-error-container hover:bg-error-container"
                                        : "text-on-success-container hover:bg-success-container"
                                    }`}
                                  >
                                    {isActive ? "Disable" : "Enable"}
                                  </button>
                                </div>
                              </PermissionGate>
                              <button
                                type="button"
                                onClick={() => void handleOpenHistory(plan)}
                                className="inline-flex items-center h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm cursor-pointer"
                              >
                                History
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

      {/* Rate History Modal */}
      {historyTarget ? (
        <div
          id="rp-history-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-gutter-lg"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rp-history-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHistoryTarget(null);
          }}
        >
          <div className="w-full max-w-3xl bg-surface-card border border-border rounded-card shadow-lg overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-gutter-xl py-gutter-lg border-b border-border flex items-center justify-between gap-gutter-md">
              <div>
                <h2 id="rp-history-title" data-design-text-token="section-heading" className="font-section text-section-heading text-on-surface">
                  {`Rate History — ${historyTarget.categoryName}`}
                </h2>
                <p data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                  {`${historyTarget.hotelName} • ${historyTarget.planName}`}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close rate history"
                onClick={() => setHistoryTarget(null)}
                className="w-8 h-8 inline-flex items-center justify-center rounded-control text-on-surface-muted hover:bg-surface-muted hover:text-on-surface cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-gutter-xl overflow-y-auto flex flex-col gap-gutter-md">
              {historyLoading ? (
                <p className="py-8 text-center font-body text-body-md text-on-surface-muted">
                  Loading rate history...
                </p>
              ) : historyError ? (
                <p role="alert" className="px-gutter-md py-3 rounded-control bg-error-container text-on-error-container font-body text-body-md">
                  {historyError}
                </p>
              ) : historyEntries.length === 0 ? (
                <p className="py-8 text-center font-body text-body-md text-on-surface-muted">
                  No rate changes recorded yet for this category.
                </p>
              ) : (
                historyEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-control border border-border bg-surface p-gutter-lg flex flex-col gap-gutter-md"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-border pb-gutter-sm">
                      <div>
                        <span className="font-label text-label-md text-on-surface">
                          {entry.action}
                        </span>
                        <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                          {`${entry.planName} • Updated by ${entry.updatedBy}`}
                        </span>
                      </div>
                      <span className="font-supporting text-supporting-sm text-on-surface-muted tabular-nums">
                        {formatHistoryDateTime(entry.updatedAt)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md text-body-md">
                      <div>
                        <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                          Weekday Rate
                        </span>
                        <span className="font-supporting text-supporting-sm text-on-surface-muted line-through mr-1.5 tabular-nums">
                          {entry.previousRates ? formatHistoryRate(entry.previousRates.weekdayRate) : ""}
                        </span>
                        <span className="font-label text-label-md text-on-surface tabular-nums">
                          {formatHistoryRate(entry.currentRates.weekdayRate)}
                        </span>
                      </div>
                      <div>
                        <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                          Weekend Rate
                        </span>
                        <span className="font-supporting text-supporting-sm text-on-surface-muted line-through mr-1.5 tabular-nums">
                          {entry.previousRates ? formatHistoryRate(entry.previousRates.weekendRate) : ""}
                        </span>
                        <span className="font-label text-label-md text-on-surface tabular-nums">
                          {formatHistoryRate(entry.currentRates.weekendRate)}
                        </span>
                      </div>
                      <div>
                        <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                          Corporate Rate
                        </span>
                        <span className="font-supporting text-supporting-sm text-on-surface-muted line-through mr-1.5 tabular-nums">
                          {entry.previousRates ? formatHistoryRate(entry.previousRates.corporateRate) : ""}
                        </span>
                        <span className="font-label text-label-md text-on-surface tabular-nums">
                          {formatHistoryRate(entry.currentRates.corporateRate)}
                        </span>
                      </div>
                      <div>
                        <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                          Extra Adult
                        </span>
                        <span className="font-supporting text-supporting-sm text-on-surface-muted line-through mr-1.5 tabular-nums">
                          {entry.previousRates ? formatHistoryRate(entry.previousRates.extraAdultCharge) : ""}
                        </span>
                        <span className="font-label text-label-md text-on-surface tabular-nums">
                          {formatHistoryRate(entry.currentRates.extraAdultCharge)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="px-gutter-xl py-gutter-md border-t border-border bg-surface flex items-center justify-end">
              <button
                type="button"
                onClick={() => setHistoryTarget(null)}
                className="h-9 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md cursor-pointer"
              >
                Close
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
