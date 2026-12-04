"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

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

type LegacyCategoryItem = {
  id?: string;
  hotelId?: string;
  name?: string;
  code?: string;
  area?: number;
  bedding?: string;
  baseRate?: number;
  maxAdults?: number;
  maxChildren?: number;
  status?: string;
  updatedAt?: string;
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

const LEGACY_STORAGE_KEY = "vconvention.roomCategories.v1";
const TOAST_FLASH_KEY = "vconvention.roomCategories.flashToast";

const BASELINE_DEFAULTS: Record<
  string,
  {
    name: string;
    code: string;
    area: number;
    bedding: string;
    baseRate: number;
    maxAdults: number;
    maxChildren: number;
    status: "active" | "inactive";
  }
> = {
  "cat-ste": {
    name: "Suite",
    code: "CAT-STE",
    area: 520,
    bedding: "King Bed + Living Lounge",
    baseRate: 9500,
    maxAdults: 3,
    maxChildren: 2,
    status: "active",
  },
  "cat-dlx": {
    name: "Deluxe",
    code: "CAT-DLX",
    area: 340,
    bedding: "Queen / Twin Bed",
    baseRate: 6000,
    maxAdults: 2,
    maxChildren: 2,
    status: "active",
  },
  "cat-std": {
    name: "Standard",
    code: "CAT-STD",
    area: 260,
    bedding: "Double Bed",
    baseRate: 3800,
    maxAdults: 2,
    maxChildren: 1,
    status: "active",
  },
  "cat-vid": {
    name: "Vididhillu",
    code: "CAT-VID",
    area: 440,
    bedding: "Heritage Courtyard & King Bed",
    baseRate: 7900,
    maxAdults: 3,
    maxChildren: 1,
    status: "active",
  },
};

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

function isUnmodifiedBaseline(item: LegacyCategoryItem): boolean {
  const base = item.id ? BASELINE_DEFAULTS[item.id] : undefined;
  if (!base || item.updatedAt) return false;
  return (
    String(item.name ?? "").trim() === base.name &&
    String(item.code ?? "").trim().toUpperCase() === base.code &&
    Number(item.area) === base.area &&
    String(item.bedding ?? "").trim() === base.bedding &&
    Number(item.baseRate) === base.baseRate &&
    Number(item.maxAdults) === base.maxAdults &&
    Number(item.maxChildren) === base.maxChildren &&
    (item.status === "inactive" ? "inactive" : "active") === base.status
  );
}

type CategoryPayload = {
  hotelId: string;
  name: string;
  code: string;
  roomAreaSqft: number;
  beddingConfiguration: string;
  baseRate: number;
  maxAdults: number;
  maxChildren: number;
  status: "active" | "inactive";
};

function fieldsDifferFromDb(payload: CategoryPayload, dbRow: RoomCategoryDto): boolean {
  return (
    payload.name !== dbRow.name ||
    payload.code !== String(dbRow.code ?? "").toUpperCase() ||
    payload.roomAreaSqft !== Number(dbRow.roomAreaSqft) ||
    payload.beddingConfiguration !== dbRow.beddingConfiguration ||
    Math.abs(payload.baseRate - Number(dbRow.baseRate)) > 0.001 ||
    payload.maxAdults !== Number(dbRow.maxAdults) ||
    payload.maxChildren !== Number(dbRow.maxChildren) ||
    payload.status !== dbRow.status
  );
}

async function migrateLegacyLocalStorageIfPresent(): Promise<RoomCategoryDto[] | null> {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;

  let localList: unknown;
  try {
    localList = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(localList) || localList.length === 0) {
    try {
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // Ignore cleanup errors.
    }
    return null;
  }

  const [hotelsData, categoriesData] = await Promise.all([
    apiJson<{ hotels: HotelOptionDto[] }>("/api/hotels"),
    apiJson<{ categories: RoomCategoryDto[] }>("/api/room-categories"),
  ]);

  const hotels = hotelsData.hotels ?? [];
  const dbList = categoriesData.categories ?? [];
  if (hotels.length === 0) return dbList;

  const defaultHotelId = hotels[0]!.id;
  const validHotelIds = new Set(hotels.map((h) => h.id));
  const dbByKey = new Map<string, RoomCategoryDto>();
  for (const row of dbList) {
    dbByKey.set(`${row.hotelId}::${String(row.code ?? "").trim().toUpperCase()}`, row);
  }

  const expectedRecords: Array<{
    hotelId: string;
    code: string;
    payload?: CategoryPayload;
    checkFields: boolean;
  }> = [];

  for (const rawItem of localList) {
    if (!rawItem || typeof rawItem !== "object") continue;
    const item = rawItem as LegacyCategoryItem;
    const targetHotelId = item.hotelId && validHotelIds.has(item.hotelId) ? item.hotelId : defaultHotelId;
    const normalizedCode = String(item.code ?? "").trim().toUpperCase();
    if (!normalizedCode) continue;

    if (isUnmodifiedBaseline(item)) {
      expectedRecords.push({ hotelId: targetHotelId, code: normalizedCode, checkFields: false });
      continue;
    }

    const payload: CategoryPayload = {
      hotelId: targetHotelId,
      name: String(item.name ?? "").trim(),
      code: normalizedCode,
      roomAreaSqft: Number(item.area),
      beddingConfiguration: String(item.bedding ?? "").trim(),
      baseRate: Number(item.baseRate),
      maxAdults: Number(item.maxAdults),
      maxChildren: Number(item.maxChildren ?? 0),
      status: item.status === "inactive" ? "inactive" : "active",
    };

    const key = `${targetHotelId}::${normalizedCode}`;
    let dbMatch = dbByKey.get(key);
    if (!dbMatch && item.id && BASELINE_DEFAULTS[item.id]) {
      dbMatch = dbByKey.get(`${targetHotelId}::${BASELINE_DEFAULTS[item.id]!.code}`);
    }

    if (!dbMatch) {
      try {
        await apiJson<{ category: RoomCategoryDto }>("/api/room-categories", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        expectedRecords.push({ hotelId: targetHotelId, code: normalizedCode, payload, checkFields: true });
      } catch (err) {
        if (err instanceof ApiRequestError && err.status === 409 && err.code === "DUPLICATE_CATEGORY_CODE") {
          expectedRecords.push({ hotelId: targetHotelId, code: normalizedCode, checkFields: false });
        } else {
          throw err;
        }
      }
      continue;
    }

    const dbIsNewer =
      Boolean(dbMatch.updatedAt) &&
      Boolean(item.updatedAt) &&
      new Date(dbMatch.updatedAt).getTime() >= new Date(item.updatedAt!).getTime();

    if (dbIsNewer || !fieldsDifferFromDb(payload, dbMatch)) {
      expectedRecords.push({
        hotelId: targetHotelId,
        code: String(dbMatch.code ?? normalizedCode).toUpperCase(),
        checkFields: false,
      });
      continue;
    }

    await apiJson<{ category: RoomCategoryDto }>(`/api/room-categories/${encodeURIComponent(dbMatch.id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    expectedRecords.push({ hotelId: targetHotelId, code: normalizedCode, payload, checkFields: true });
  }

  const verifiedData = await apiJson<{ categories: RoomCategoryDto[] }>("/api/room-categories");
  const verifiedList = verifiedData.categories ?? [];
  const verifiedMap = new Map<string, RoomCategoryDto>();
  for (const row of verifiedList) {
    verifiedMap.set(`${row.hotelId}::${String(row.code ?? "").trim().toUpperCase()}`, row);
  }

  const allVerified = expectedRecords.every((exp) => {
    const row = verifiedMap.get(`${exp.hotelId}::${exp.code}`);
    if (!row) return false;
    if (!exp.checkFields || !exp.payload) return true;
    return !fieldsDifferFromDb(exp.payload, row);
  });

  if (!allVerified) {
    throw new Error("Could not verify all migrated categories in PostgreSQL.");
  }

  try {
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors.
  }

  return verifiedList;
}

function formatInr(amount: number): string {
  const num = Number(amount);
  if (!Number.isFinite(num)) return "₹0";
  return `₹${num.toLocaleString("en-IN")}`;
}

function pickDefaultPropertyId(options: Array<{ id: string; name: string }>): string {
  if (options.length === 0) return "";
  const preferred = options.find((opt) => {
    const normalizedName = opt.name.toLowerCase().replace(/[^a-z0-9]/g, "");
    return normalizedName.includes("vconvention") || opt.id === "VCH-DEMO";
  });
  return (preferred ?? options[0]!).id;
}

export default function RoomCategoriesPage() {
  const router = useRouter();
  const [categories, setCategories] = useState<RoomCategoryDto[]>([]);
  const [hotels, setHotels] = useState<HotelOptionDto[]>([]);
  const [loaded, setLoaded] = useState(false);

  const [filterProperty, setFilterProperty] = useState("");
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterPrice, setFilterPrice] = useState("all");
  const [openDropdown, setOpenDropdown] = useState<"property" | "cat" | "status" | "price" | null>(null);

  const [confirmTarget, setConfirmTarget] = useState<RoomCategoryDto | null>(null);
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
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  const loadFromDatabase = useCallback(async () => {
    const data = await apiJson<{ categories: RoomCategoryDto[] }>("/api/room-categories");
    setCategories(data.categories ?? []);
    setLoaded(true);
  }, []);

  useEffect(() => {
    document.title = "Room Categories — VCONVENTION Super Admin";
  }, []);

  useEffect(() => {
    let active = true;

    apiJson<{ hotels: HotelOptionDto[] }>("/api/hotels?status=active")
      .then((data) => {
        if (!active || !Array.isArray(data.hotels)) return;
        setHotels(data.hotels);
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof ApiRequestError && err.status === 401) {
          router.replace("/login");
        }
      });

    migrateLegacyLocalStorageIfPresent()
      .then((migrated) => {
        if (!active) return;
        if (Array.isArray(migrated)) {
          setCategories(migrated);
          setLoaded(true);
          return;
        }
        return loadFromDatabase();
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof ApiRequestError && err.status === 401) {
          router.replace("/login");
          return;
        }
        const message = err instanceof Error ? err.message : "Failed to load room categories from database.";
        showToast(message, true);
        loadFromDatabase().catch((fallbackErr: unknown) => {
          if (fallbackErr instanceof ApiRequestError && fallbackErr.status === 401) {
            router.replace("/login");
          }
        });
      });

    let flashTimer: ReturnType<typeof setTimeout> | null = null;
    try {
      const flash = window.sessionStorage.getItem(TOAST_FLASH_KEY);
      if (flash) {
        window.sessionStorage.removeItem(TOAST_FLASH_KEY);
        flashTimer = setTimeout(() => {
          if (active) showToast(flash);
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
  }, [loadFromDatabase, router, showToast]);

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
    for (const hotel of hotels) {
      if (hotel.id && !byId.has(hotel.id)) {
        byId.set(hotel.id, { id: hotel.id, name: hotel.name });
      }
    }
    for (const cat of categories) {
      if (cat.hotelId && !byId.has(cat.hotelId)) {
        byId.set(cat.hotelId, { id: cat.hotelId, name: cat.hotelName || "Property" });
      }
    }
    return Array.from(byId.values());
  }, [hotels, categories]);

  const defaultPropertyId = useMemo(() => pickDefaultPropertyId(propertyOptions), [propertyOptions]);

  const activePropertyId = useMemo(() => {
    if (filterProperty && propertyOptions.some((hotel) => hotel.id === filterProperty)) {
      return filterProperty;
    }
    return defaultPropertyId;
  }, [filterProperty, propertyOptions, defaultPropertyId]);

  const propertyCategories = useMemo(() => {
    return categories.filter((cat) => !activePropertyId || cat.hotelId === activePropertyId);
  }, [categories, activePropertyId]);

  const categoryOptions = useMemo(() => {
    const seen = new Set<string>();
    const options: Array<{ code: string; name: string }> = [];
    for (const cat of propertyCategories) {
      const code = String(cat.code ?? "").trim().toUpperCase();
      if (!code || seen.has(code)) continue;
      seen.add(code);
      options.push({ code, name: cat.name });
    }
    return options;
  }, [propertyCategories]);

  const filteredCategories = useMemo(() => {
    let result = propertyCategories.filter((cat) => {
      if (filterCategory !== "all" && String(cat.code ?? "").trim().toUpperCase() !== filterCategory) {
        return false;
      }
      if (filterStatus !== "all" && cat.status !== filterStatus) {
        return false;
      }
      const rate = Number(cat.baseRate);
      if (filterPrice === "under-5000" && !(rate < 5000)) return false;
      if (filterPrice === "5000-8000" && !(rate >= 5000 && rate <= 8000)) return false;
      if (filterPrice === "above-8000" && !(rate > 8000)) return false;
      return true;
    });

    if (filterPrice === "price-asc") {
      result = result.slice().sort((a, b) => Number(a.baseRate) - Number(b.baseRate));
    } else if (filterPrice === "price-desc") {
      result = result.slice().sort((a, b) => Number(b.baseRate) - Number(a.baseRate));
    }

    return result;
  }, [propertyCategories, filterCategory, filterStatus, filterPrice]);

  const hasActiveFilter =
    (defaultPropertyId !== "" && activePropertyId !== defaultPropertyId) ||
    filterCategory !== "all" ||
    filterStatus !== "all" ||
    filterPrice !== "all";

  function resetFilters() {
    setFilterProperty(defaultPropertyId);
    setFilterCategory("all");
    setFilterStatus("all");
    setFilterPrice("all");
  }

  async function handleConfirmToggle() {
    if (!confirmTarget || isToggling) return;
    const disabling = confirmTarget.status !== "inactive";
    const nextStatus = disabling ? "inactive" : "active";
    setIsToggling(true);

    try {
      await apiJson<{ category: RoomCategoryDto }>(`/api/room-categories/${encodeURIComponent(confirmTarget.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      await loadFromDatabase();
      setConfirmTarget(null);
      showToast(disabling ? "Room category disabled successfully." : "Room category enabled successfully.");
    } catch (err: unknown) {
      setConfirmTarget(null);
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/login");
        return;
      }
      const message = err instanceof Error ? err.message : "Failed to update room category status.";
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
                <span data-design-text-token="label-md" className="font-label text-label-md">Room Categories</span>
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
        <main className="flex-1 p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg sm:gap-gutter-xl">
          {/* Page Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <h1 data-design-text-token="page-title" className="font-title text-page-title text-on-surface">
                Room Categories
              </h1>
              <p data-design-text-token="body-md" className="font-body text-body-md text-on-surface-muted">
                Configure room types, occupancy limits, bedding, and base tariffs for V Convention.
              </p>
            </div>
            <Link
              id="add-category-btn"
              href={
                activePropertyId
                  ? `/dashboard/add-edit-room-category?mode=add&hotelId=${encodeURIComponent(activePropertyId)}`
                  : "/dashboard/add-edit-room-category?mode=add"
              }
              prefetch={false}
              data-component-id="button-with-icon"
              data-component-type="button"
              data-component-variant="with-icon"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover transition-colors duration-state-change"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14" />
                <path d="M12 5v14" />
              </svg>
              <span data-design-text-token="label-md" className="font-label text-label-md">Add Category</span>
            </Link>
          </div>

          {/* Filters Bar */}
          <section aria-label="Room Category Filters" className="bg-surface-card border border-border rounded-card px-gutter-lg py-gutter-md sm:px-gutter-xl sm:py-gutter-lg flex flex-col sm:flex-row sm:flex-wrap lg:flex-nowrap sm:items-center justify-between gap-gutter-sm sm:gap-gutter-md">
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
                  },
                  options:
                    propertyOptions.length === 0
                      ? [{ value: "", label: "Loading..." }]
                      : propertyOptions.map((hotel) => ({ value: hotel.id, label: hotel.name })),
                },
                {
                  key: "cat" as const,
                  id: "filter-category",
                  ariaLabel: "Filter by Category",
                  value: filterCategory,
                  onValueChange: (val: string) => setFilterCategory(val),
                  options: [
                    { value: "all", label: "All Categories" },
                    ...categoryOptions.map((opt) => ({ value: opt.code, label: `${opt.name} (${opt.code})` })),
                  ],
                },
                {
                  key: "status" as const,
                  id: "filter-status",
                  ariaLabel: "Filter by Status",
                  value: filterStatus,
                  onValueChange: (val: string) => setFilterStatus(val),
                  options: [
                    { value: "all", label: "All Statuses" },
                    { value: "active", label: "Enabled (Active)" },
                    { value: "inactive", label: "Disabled (Inactive)" },
                  ],
                },
                {
                  key: "price" as const,
                  id: "filter-price",
                  ariaLabel: "Filter by Price",
                  value: filterPrice,
                  onValueChange: (val: string) => setFilterPrice(val),
                  options: [
                    { value: "all", label: "All Prices" },
                    { value: "under-5000", label: "Under ₹5,000" },
                    { value: "5000-8000", label: "₹5,000 – ₹8,000" },
                    { value: "above-8000", label: "Above ₹8,000" },
                    { value: "price-asc", label: "Price: Low to High" },
                    { value: "price-desc", label: "Price: High to Low" },
                  ],
                },
              ].map((filter) => (
                <div key={filter.id} className="relative inline-flex items-center w-full sm:w-auto min-w-0">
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
                    className="appearance-none w-full sm:w-auto sm:max-w-[165px] xl:max-w-[200px] truncate h-10 pl-3 pr-8 rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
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
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-end sm:ml-auto shrink-0 gap-gutter-sm sm:gap-gutter-md w-full sm:w-auto">
              <span id="filter-count" data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm text-on-surface-muted whitespace-nowrap">
                {loaded ? `Showing ${filteredCategories.length} of ${propertyCategories.length} categories` : ""}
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

          {/* Room Category Cards */}
          {filteredCategories.length > 0 ? (
            <section id="room-categories-grid" aria-label="Room Category Cards" className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg items-stretch">
              {filteredCategories.map((cat) => {
                const isActive = cat.status !== "inactive";
                return (
                  <article
                    key={cat.id}
                    data-component-id="card-action"
                    data-component-type="card"
                    data-component-variant="action"
                    data-category-id={cat.id}
                    className="h-full bg-surface-card border border-border rounded-card p-gutter-lg sm:p-gutter-xl flex flex-col justify-between gap-gutter-lg"
                  >
                    <div className="flex flex-col gap-gutter-md">
                      <header className="flex items-start justify-between gap-gutter-sm">
                        <div className="min-w-0">
                          <h2 data-design-text-token="section-heading" className="font-section text-section-heading text-on-surface break-words">
                            {cat.name}
                          </h2>
                          <p data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5 break-words">
                            Code: {cat.code} • {cat.roomAreaSqft} sq ft • {cat.beddingConfiguration}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 inline-flex items-center px-2.5 py-1 rounded-full font-supporting text-supporting-sm ${
                            isActive
                              ? "bg-success-container text-on-success-container"
                              : "bg-surface-muted text-on-surface-muted"
                          }`}
                        >
                          <span data-design-text-token="supporting-sm">{isActive ? "Active" : "Inactive"}</span>
                        </span>
                      </header>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-gutter-md pt-gutter-md border-t border-border">
                        <div>
                          <p data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm text-on-surface-muted">Base Rate</p>
                          <p data-design-text-token="card-title" className="font-body text-card-title text-on-surface tabular-nums">
                            {formatInr(cat.baseRate)}
                          </p>
                        </div>
                        <div>
                          <p data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm text-on-surface-muted">Max Guests</p>
                          <p data-design-text-token="card-title" className="font-body text-card-title text-on-surface tabular-nums">
                            {cat.maxAdults}A + {cat.maxChildren}C
                          </p>
                        </div>
                        <div>
                          <p data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm text-on-surface-muted">Total Rooms</p>
                          <p data-design-text-token="card-title" className="font-body text-card-title text-on-surface tabular-nums">
                            {cat.totalRooms ?? 0}
                          </p>
                        </div>
                      </div>
                    </div>

                    <footer className="flex flex-col sm:flex-row sm:items-center justify-between pt-gutter-md border-t border-border gap-gutter-sm">
                      <span data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm text-on-surface-muted">
                        {cat.amenitiesCount ?? 0} Amenities linked
                      </span>
                      <div className="flex items-center gap-gutter-xs w-full sm:w-auto">
                        <button
                          type="button"
                          data-action="toggle-status"
                          data-id={cat.id}
                          onClick={() => setConfirmTarget(cat)}
                          className={`flex-1 sm:flex-initial justify-center h-9 px-gutter-md rounded-control border border-border bg-surface-card font-label text-label-md ${
                            isActive
                              ? "text-on-error-container hover:bg-error-container"
                              : "text-on-success-container hover:bg-success-container"
                          }`}
                        >
                          {isActive ? "Disable" : "Enable"}
                        </button>
                        <Link
                          href={`/dashboard/add-edit-room-category?mode=edit&id=${encodeURIComponent(cat.id)}`}
                          prefetch={false}
                          data-action="edit-category"
                          data-id={cat.id}
                          className="inline-flex items-center justify-center flex-1 sm:flex-initial h-9 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
                        >
                          Edit Category
                        </Link>
                      </div>
                    </footer>
                  </article>
                );
              })}
            </section>
          ) : loaded && categories.length > 0 ? (
            <div id="room-categories-empty" className="bg-surface-card border border-border rounded-card p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
              <p data-design-text-token="body-md" className="font-body text-body-md text-on-surface-muted">
                No room categories match the selected filters.
              </p>
              <button
                id="empty-reset-btn"
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center justify-center h-9 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
              >
                Reset Filters
              </button>
            </div>
          ) : null}
        </main>
      </div>

      {/* Confirmation Modal */}
      {confirmTarget ? (
        <div
          id="rc-confirm-modal"
          className="fixed inset-0 z-50 bg-on-surface/40 flex items-center justify-center p-gutter-lg"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rc-confirm-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isToggling) setConfirmTarget(null);
          }}
        >
          <div className="w-full max-w-md bg-surface-card border border-border rounded-card p-gutter-xl shadow-lg flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <h2 id="rc-confirm-title" data-design-text-token="section-heading" className="font-section text-section-heading text-on-surface">
                {disablingTarget ? "Disable Room Category" : "Enable Room Category"}
              </h2>
              <p id="rc-confirm-message" data-design-text-token="body-md" className="font-body text-body-md text-on-surface-muted">
                {disablingTarget
                  ? `Disable "${confirmTarget.name}" (${confirmTarget.code})? It will be unavailable for new reservations, while existing rooms and confirmed bookings remain unaffected.`
                  : `Enable "${confirmTarget.name}" (${confirmTarget.code})? It will become active and available again.`}
              </p>
            </div>
            <div className="flex items-center justify-end gap-gutter-md pt-gutter-md border-t border-border">
              <button
                id="rc-confirm-cancel"
                type="button"
                disabled={isToggling}
                onClick={() => setConfirmTarget(null)}
                className="inline-flex items-center justify-center h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
              >
                Cancel
              </button>
              <button
                id="rc-confirm-accept"
                type="button"
                disabled={isToggling}
                onClick={handleConfirmToggle}
                className={`inline-flex items-center justify-center h-10 px-gutter-lg rounded-control text-on-primary font-label text-label-md disabled:opacity-60 ${
                  disablingTarget ? "bg-error hover:opacity-90" : "bg-primary hover:bg-primary-hover"
                }`}
              >
                {disablingTarget ? "Disable" : "Enable"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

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
