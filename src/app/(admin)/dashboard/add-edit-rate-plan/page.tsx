"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AdminSidebar } from "@/components/dashboard/admin-sidebar";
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
  status: "active" | "inactive";
};

type MealPlanOptionDto = {
  id: string;
  label: string;
  value: string;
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

function datesOverlap(fromA: string, untilA: string, fromB: string, untilB: string): boolean {
  if (!fromA || !untilA || !fromB || !untilB) return false;
  return fromA <= untilB && untilA >= fromB;
}

type FormValues = {
  hotelId: string;
  roomCategoryId: string;
  planName: string;
  weekdayRate: string;
  weekendRate: string;
  corporateRate: string;
  extraAdultCharge: string;
  defaultMealPlan: string;
  effectiveFrom: string;
  effectiveUntil: string;
  isActive: boolean;
};

const EMPTY_FORM: FormValues = {
  hotelId: "",
  roomCategoryId: "",
  planName: "",
  weekdayRate: "",
  weekendRate: "",
  corporateRate: "",
  extraAdultCharge: "",
  defaultMealPlan: "",
  effectiveFrom: "",
  effectiveUntil: "",
  isActive: true,
};

type RatePlanFieldName =
  | "hotelId"
  | "roomCategoryId"
  | "planName"
  | "weekdayRate"
  | "weekendRate"
  | "corporateRate"
  | "extraAdultCharge"
  | "defaultMealPlan"
  | "effectiveFrom"
  | "effectiveUntil";

function renderFieldError(message?: string, id?: string) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      data-design-text-token="supporting-sm"
      className="font-supporting text-supporting-sm text-on-error-container"
    >
      {message}
    </p>
  );
}

function fieldBorderClass(hasError: boolean): string {
  return hasError
    ? "border-error focus:border-error focus:ring-2 focus:ring-error/20"
    : "border-border focus:border-primary focus:ring-2 focus:ring-primary/20";
}

function RatePlanFormInner({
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
  const [lockedHotelName, setLockedHotelName] = useState("");
  const [lockedCategoryLabel, setLockedCategoryLabel] = useState("");

  const [hotels, setHotels] = useState<HotelOptionDto[]>([]);
  const [categories, setCategories] = useState<RoomCategoryDto[]>([]);
  const [mealPlanOptions, setMealPlanOptions] = useState<MealPlanOptionDto[]>([]);
  const [existingPlans, setExistingPlans] = useState<RoomRatePlanDto[]>([]);
  const [todayIso, setTodayIso] = useState("");

  const [form, setForm] = useState<FormValues>(EMPTY_FORM);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<RatePlanFieldName, string>>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const nameRef = useRef<HTMLInputElement>(null);
  const weekdayRef = useRef<HTMLInputElement>(null);
  const weekendRef = useRef<HTMLInputElement>(null);
  const corporateRef = useRef<HTMLInputElement>(null);
  const extraRef = useRef<HTMLInputElement>(null);
  const fromRef = useRef<HTMLInputElement>(null);
  const toRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((message: string, isError = false) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, isError });
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  const clearFieldError = useCallback((field: RatePlanFieldName) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }, []);

  const showError = useCallback((message: string, focusEl?: HTMLElement | null) => {
    setErrorBanner(message);
    if (focusEl && typeof focusEl.focus === "function") {
      focusEl.scrollIntoView({ behavior: "smooth", block: "center" });
      focusEl.focus({ preventScroll: true });
    }
  }, []);

  const fillFormFromPlan = useCallback((plan: RoomRatePlanDto) => {
    setIsEditMode(true);
    setEditingId(plan.id);
    setLockedHotelName(plan.hotelName);
    setLockedCategoryLabel(`${plan.categoryName} (${plan.categoryCode})`);
    setErrorBanner(null);
    setFieldErrors({});
    setForm({
      hotelId: plan.hotelId,
      roomCategoryId: plan.roomCategoryId,
      planName: plan.planName ?? "",
      weekdayRate: String(plan.weekdayRate ?? ""),
      weekendRate: String(plan.weekendRate ?? ""),
      corporateRate: String(plan.corporateRate ?? "0"),
      extraAdultCharge: String(plan.extraAdultCharge ?? "0"),
      defaultMealPlan: plan.defaultMealPlan ?? "cp",
      effectiveFrom: plan.effectiveFrom ?? "",
      effectiveUntil: plan.effectiveUntil ?? "",
      isActive: plan.status !== "inactive",
    });
  }, []);

  const loadWorkspaceAndPlan = useCallback(
    async (targetId: string, requestEdit: boolean) => {
      const [hotelsRes, catsRes, pricingRes, mealRes] = await Promise.all([
        apiJson<{ hotels: HotelOptionDto[] }>("/api/hotels?status=active"),
        apiJson<{ categories: RoomCategoryDto[] }>("/api/room-categories"),
        apiJson<{ ratePlans: RoomRatePlanDto[] }>("/api/room-pricing"),
        apiJson<{ options: MealPlanOptionDto[] }>(
          "/api/dropdown-settings?key=default_meal_plan&activeOnly=true",
        ).catch(() => ({ options: [] })),
      ]);

      const fetchedHotels = hotelsRes.hotels ?? [];
      const fetchedCats = catsRes.categories ?? [];
      const fetchedPlans = pricingRes.ratePlans ?? [];

      setHotels(fetchedHotels);
      setCategories(fetchedCats);
      setExistingPlans(fetchedPlans);
      if (Array.isArray(mealRes.options)) {
        setMealPlanOptions(mealRes.options);
      }

      if (requestEdit) {
        let plan: RoomRatePlanDto | null = null;
        if (targetId) {
          const detail = await apiJson<{ ratePlan: RoomRatePlanDto }>(
            `/api/room-pricing/${encodeURIComponent(targetId)}`,
          );
          plan = detail.ratePlan ?? null;
        } else {
          plan = fetchedPlans[0] ?? null;
        }

        if (plan) {
          fillFormFromPlan(plan);
          return;
        }
        setIsEditMode(false);
        setErrorBanner("No rate plan found to edit. Switched to Add Rate Plan.");
      }

      const hotelWithCats = fetchedHotels.find((h) => fetchedCats.some((c) => c.hotelId === h.id));
      const defaultHotel =
        queryHotelId && fetchedHotels.some((h) => h.id === queryHotelId)
          ? queryHotelId
          : (hotelWithCats?.id ?? fetchedHotels[0]?.id ?? "");
      setForm({ ...EMPTY_FORM, hotelId: defaultHotel });
    },
    [fillFormFromPlan, queryHotelId],
  );

  useEffect(() => {
    document.title = `${isEditMode ? "Edit Rate Plan" : "Add Rate Plan"} — VCONVENTION Super Admin`;
  }, [isEditMode]);

  useEffect(() => {
    let active = true;
    void Promise.resolve()
      .then(() => {
        if (!active) return;
        const now = new Date();
        const localIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
        setTodayIso(localIso);
        return loadWorkspaceAndPlan(queryId, initialEditRequested);
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof ApiRequestError && err.status === 401) {
          router.replace("/login");
          return;
        }
        const message = err instanceof Error ? err.message : "Failed to load rate plan details.";
        showError(message);
      });

    return () => {
      active = false;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
    // Initial data load for route / query mode.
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

  const hotelCategories = useMemo(() => {
    return categories.filter((c) => c.hotelId === form.hotelId && (isEditMode || c.status !== "inactive"));
  }, [categories, form.hotelId, isEditMode]);

  const conflictingCategoryIds = useMemo(() => {
    const checkFrom = form.effectiveFrom;
    const checkUntil = form.effectiveUntil || form.effectiveFrom;
    if (isEditMode || !form.hotelId) {
      return new Set<string>();
    }
    const ids = new Set<string>();

    for (const cat of hotelCategories) {
      const overlap =
        checkFrom && checkUntil >= checkFrom
          ? existingPlans.find(
              (plan) =>
                plan.status === "active" &&
                plan.hotelId === form.hotelId &&
                plan.roomCategoryId === cat.id &&
                datesOverlap(checkFrom, checkUntil, plan.effectiveFrom, plan.effectiveUntil),
            )
          : todayIso
            ? existingPlans.find(
                (plan) =>
                  plan.status === "active" &&
                  plan.hotelId === form.hotelId &&
                  plan.roomCategoryId === cat.id &&
                  plan.effectiveUntil >= todayIso,
              )
            : undefined;

      if (overlap) {
        ids.add(cat.id);
      }
    }
    return ids;
  }, [isEditMode, form.hotelId, form.effectiveFrom, form.effectiveUntil, hotelCategories, existingPlans, todayIso]);

  const availableCategories = useMemo(() => {
    if (isEditMode) return hotelCategories;
    return hotelCategories.filter((c) => !conflictingCategoryIds.has(c.id));
  }, [isEditMode, hotelCategories, conflictingCategoryIds]);

  const editHotelName = useMemo(() => {
    if (lockedHotelName) return lockedHotelName;
    const matched = hotels.find((h) => h.id === form.hotelId);
    return matched?.name ?? "V Convention";
  }, [lockedHotelName, hotels, form.hotelId]);

  function handleDateChange(field: "effectiveFrom" | "effectiveUntil", nextValue: string) {
    const nextFrom = field === "effectiveFrom" ? nextValue : form.effectiveFrom;
    const nextUntil = field === "effectiveUntil" ? nextValue : form.effectiveUntil;

    const effectiveCheckUntil = nextUntil || nextFrom;
    let nextCategoryId = form.roomCategoryId;
    if (!isEditMode && nextCategoryId && form.hotelId && nextFrom && effectiveCheckUntil >= nextFrom) {
      const hasOverlap = existingPlans.some(
        (plan) =>
          plan.status === "active" &&
          plan.hotelId === form.hotelId &&
          plan.roomCategoryId === nextCategoryId &&
          datesOverlap(nextFrom, effectiveCheckUntil, plan.effectiveFrom, plan.effectiveUntil),
      );
      if (hasOverlap) {
        nextCategoryId = "";
      }
    }

    clearFieldError(field);
    if (nextCategoryId !== form.roomCategoryId) clearFieldError("roomCategoryId");
    setForm((p) => ({
      ...p,
      [field]: nextValue,
      roomCategoryId: nextCategoryId,
    }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;
    setErrorBanner(null);

    const nextErrors: Partial<Record<RatePlanFieldName, string>> = {};
    let firstFocusEl: HTMLElement | null = null;
    const addError = (field: RatePlanFieldName, message: string, el: HTMLElement | null) => {
      nextErrors[field] = message;
      if (!firstFocusEl && el) firstFocusEl = el;
    };

    if (!form.hotelId) {
      addError("hotelId", "Please select a hotel / property.", document.getElementById("rp-hotel"));
    }
    if (!form.roomCategoryId) {
      addError(
        "roomCategoryId",
        "Please select an available room category.",
        document.getElementById("rp-category"),
      );
    }
    if (!form.planName.trim()) addError("planName", "Rate plan name is required.", nameRef.current);

    const weekdayRate = Number(form.weekdayRate);
    if (!form.weekdayRate.trim() || !Number.isFinite(weekdayRate) || weekdayRate <= 0) {
      addError("weekdayRate", "Weekday base rate must be greater than 0.", weekdayRef.current);
    }

    const weekendRate = Number(form.weekendRate);
    if (form.weekendRate.trim() === "" || !Number.isFinite(weekendRate) || weekendRate < 0) {
      addError("weekendRate", "Weekend rate must be 0 or greater.", weekendRef.current);
    }

    const corporateRate = form.corporateRate.trim() === "" ? 0 : Number(form.corporateRate);
    if (!Number.isFinite(corporateRate) || corporateRate < 0) {
      addError("corporateRate", "Corporate rate cannot be negative.", corporateRef.current);
    }

    const extraAdultCharge = Number(form.extraAdultCharge);
    if (form.extraAdultCharge.trim() === "" || !Number.isFinite(extraAdultCharge) || extraAdultCharge < 0) {
      addError("extraAdultCharge", "Extra bed / adult charge must be 0 or greater.", extraRef.current);
    }

    if (!form.defaultMealPlan) {
      addError(
        "defaultMealPlan",
        "Please select a default meal plan.",
        document.getElementById("rp-meal"),
      );
    }
    if (!form.effectiveFrom) {
      addError("effectiveFrom", "Effective From date is required.", fromRef.current);
    }
    if (!form.effectiveUntil) {
      addError("effectiveUntil", "Effective Until date is required.", toRef.current);
    } else if (form.effectiveFrom && form.effectiveUntil < form.effectiveFrom) {
      addError("effectiveUntil", "Effective Until date must be on or after Effective From date.", toRef.current);
    }

    if (form.isActive && form.hotelId && form.roomCategoryId && form.effectiveFrom && form.effectiveUntil >= form.effectiveFrom) {
      const overlap = existingPlans.find(
        (plan) =>
          plan.status === "active" &&
          plan.id !== editingId &&
          plan.hotelId === form.hotelId &&
          plan.roomCategoryId === form.roomCategoryId &&
          datesOverlap(form.effectiveFrom, form.effectiveUntil, plan.effectiveFrom, plan.effectiveUntil),
      );
      if (overlap && !nextErrors.roomCategoryId) {
        addError(
          "roomCategoryId",
          `Selected category already has an active rate plan covering ${overlap.effectiveFrom} to ${overlap.effectiveUntil}.`,
          document.getElementById("rp-category"),
        );
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      const focusTarget = firstFocusEl as HTMLElement | null;
      if (focusTarget && typeof focusTarget.focus === "function") {
        focusTarget.scrollIntoView({ behavior: "smooth", block: "center" });
        focusTarget.focus({ preventScroll: true });
      }
      return;
    }

    setFieldErrors({});

    const payload = {
      hotelId: form.hotelId,
      roomCategoryId: form.roomCategoryId,
      planName: form.planName.trim(),
      weekdayRate,
      weekendRate,
      corporateRate,
      extraAdultCharge,
      defaultMealPlan: form.defaultMealPlan,
      effectiveFrom: form.effectiveFrom,
      effectiveUntil: form.effectiveUntil,
      status: form.isActive ? "active" : "inactive",
    };

    setIsSaving(true);
    try {
      if (isEditMode && editingId) {
        await apiJson<{ ratePlan: RoomRatePlanDto }>(`/api/room-pricing/${encodeURIComponent(editingId)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        await apiJson<{ ratePlan: RoomRatePlanDto }>("/api/room-pricing", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }

      const successMessage = isEditMode
        ? "Rate plan updated successfully."
        : "Rate plan created successfully.";
      try {
        window.sessionStorage.setItem(TOAST_FLASH_KEY, successMessage);
      } catch {
        // Ignore sessionStorage errors.
      }
      showToast(successMessage);
      router.replace("/dashboard/room-pricing");
    } catch (err: unknown) {
      setIsSaving(false);
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/login");
        return;
      }
      const message = err instanceof Error ? err.message : "Failed to save rate plan.";
      if (err instanceof ApiRequestError && err.code === "OVERLAPPING_RATE_PLAN") {
        setFieldErrors({ roomCategoryId: message });
        const catEl = document.getElementById("rp-category");
        if (catEl) {
          catEl.scrollIntoView({ behavior: "smooth", block: "center" });
          catEl.focus({ preventScroll: true });
        }
        return;
      }
      showError(message);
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
    <div className="min-h-screen flex bg-surface overflow-x-clip">
      <AdminSidebar
        activeHref="/dashboard/room-pricing"
        mobileOpen={mobileSidebarOpen}
        onMobileClose={() => setMobileSidebarOpen(false)}
      />

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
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
                type="button"
                aria-label="Notifications"
                aria-expanded={notifOpen}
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
                <span aria-hidden="true" className="absolute top-1.5 right-1.5 inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-primary text-on-primary font-supporting text-[10px] font-medium leading-none">
                  4
                </span>
              </button>
              <div id="notification-dropdown" hidden={!notifOpen} className="absolute right-0 mt-gutter-sm w-[calc(100vw-2rem)] sm:w-80 bg-surface-card border border-border rounded-card shadow-sm z-30 overflow-hidden">
                <div className="px-gutter-lg py-gutter-md border-b border-border flex items-center justify-between">
                  <span className="font-body text-card-title text-on-surface">Notifications</span>
                  <span className="font-supporting text-supporting-sm text-primary">4 unread</span>
                </div>
              </div>
            </div>

            <div className="relative" id="profile-wrapper" ref={profileRef}>
              <button
                id="profile-btn"
                type="button"
                aria-label="User profile menu"
                aria-expanded={profileOpen}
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
                  <span className="font-body text-body-md">Edit Profile</span>
                </a>
                <div className="my-gutter-xs border-t border-border" />
                <a href="#logout" onClick={handleLogout} className="flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm text-on-error-container hover:bg-error-container">
                  <span className="font-body text-body-md">Logout</span>
                </a>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content — 100% content width */}
        <main className="flex-1 p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg sm:gap-gutter-xl w-full">
          <div className="sticky top-16 z-10 -mx-gutter-lg -mt-gutter-lg sm:-mx-gutter-xl sm:-mt-gutter-xl flex flex-col gap-gutter-sm border-b border-border bg-surface/95 px-gutter-lg sm:px-gutter-xl py-gutter-md backdrop-blur-sm">
            <button
              type="button"
              onClick={() => router.push("/dashboard/room-pricing")}
              className="inline-flex items-center gap-gutter-xs text-on-surface-muted hover:text-primary w-fit cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m12 19-7-7 7-7" />
                <path d="M19 12H5" />
              </svg>
              <span data-design-text-token="label-md" className="font-label text-label-md">Back to Room Pricing</span>
            </button>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs min-w-0">
                <h1 id="page-heading" data-design-text-token="page-title" className="font-title text-page-title text-on-surface">
                  {isEditMode ? "Edit Rate Plan" : "Add Rate Plan"}
                </h1>
                <p data-design-text-token="body-md" className="font-body text-body-md text-on-surface-muted">
                  {isEditMode
                    ? `Configure base tariffs, weekend multipliers, seasonal overrides, and meal-plan surcharges for ${editHotelName}.`
                    : "Configure base tariffs, weekend multipliers, seasonal overrides, and meal-plan surcharges."}
                </p>
              </div>
              <div className="flex flex-row items-center justify-end gap-gutter-sm sm:gap-gutter-md shrink-0 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => router.push("/dashboard/room-pricing")}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md whitespace-nowrap cursor-pointer"
                >
                  <span data-design-text-token="label-md">Cancel</span>
                </button>
                <PermissionGate
                  permission={
                    isEditMode
                      ? ["hotels.update", "room_pricing.update", "room_categories.update"]
                      : ["hotels.update", "room_pricing.create", "room_categories.create"]
                  }
                  hotelId={form.hotelId}
                >
                  <button
                    type="submit"
                    form="rate-plan-form"
                    disabled={isSaving}
                    className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md whitespace-nowrap disabled:opacity-50 cursor-pointer"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                    <span data-design-text-token="label-md">
                      {isSaving
                        ? isEditMode
                          ? "Updating..."
                          : "Saving..."
                        : isEditMode
                          ? "Update Rate Plan"
                          : "Save Rate Plan"}
                    </span>
                  </button>
                </PermissionGate>
              </div>
            </div>
          </div>

          <form id="rate-plan-form" noValidate onSubmit={handleSubmit} className="bg-surface-card border border-border rounded-card p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-xl w-full">
            {errorBanner ? (
              <div id="form-error-banner" role="alert" className="rounded-control px-gutter-md py-gutter-sm bg-error-container text-on-error-container border border-error/30 font-supporting text-supporting-sm">
                {errorBanner}
              </div>
            ) : null}

            <section className="flex flex-col gap-gutter-lg">
              <div className="pb-gutter-md border-b border-border flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h2 data-design-text-token="section-heading" className="font-section text-section-heading text-on-surface">
                    Rate Plan Details
                  </h2>
                  <p data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                    Applies to direct walk-in reservations and synced OTA channels.
                  </p>
                </div>
                {isEditMode ? (
                  <span
                    id="rate-plan-status-badge"
                    className={`inline-flex items-center px-2.5 py-1 rounded-full font-supporting text-supporting-sm ${
                      form.isActive
                        ? "bg-success-container text-on-success-container"
                        : "bg-surface-muted text-on-surface-muted"
                    }`}
                  >
                    <span data-design-text-token="supporting-sm">{form.isActive ? "Active" : "Inactive"}</span>
                  </span>
                ) : null}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
                {/* Hotel / Property */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rp-hotel" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
                    Hotel / Property <span className="text-error">*</span>
                  </label>
                  <Select
                    id="rp-hotel"
                    disabled={isEditMode}
                    aria-invalid={Boolean(fieldErrors.hotelId)}
                    value={form.hotelId}
                    onChange={(e) => {
                      clearFieldError("hotelId");
                      clearFieldError("roomCategoryId");
                      setForm((p) => ({ ...p, hotelId: e.target.value, roomCategoryId: "" }));
                    }}
                    wrapperClassName="relative w-full"
                    className={`w-full pl-3 pr-9 ${
                      isEditMode
                        ? "bg-surface-muted text-on-surface-muted border-border"
                        : fieldBorderClass(Boolean(fieldErrors.hotelId))
                    }`}
                    iconClassName="w-4 h-4 right-3"
                  >
                    {isEditMode && lockedHotelName ? (
                      <option value={form.hotelId}>{lockedHotelName}</option>
                    ) : (
                      <>
                        <option value="">Select hotel / property</option>
                        {hotels.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.name}
                          </option>
                        ))}
                      </>
                    )}
                  </Select>
                  {renderFieldError(fieldErrors.hotelId, "err-rp-hotel")}
                </div>

                {/* Room Category */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rp-category" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
                    Room Category <span className="text-error">*</span>
                  </label>
                  <Select
                    id="rp-category"
                    disabled={isEditMode}
                    aria-invalid={Boolean(fieldErrors.roomCategoryId)}
                    value={form.roomCategoryId}
                    onChange={(e) => {
                      clearFieldError("roomCategoryId");
                      setForm((p) => ({ ...p, roomCategoryId: e.target.value }));
                    }}
                    wrapperClassName="relative w-full"
                    className={`w-full pl-3 pr-9 ${
                      isEditMode
                        ? "bg-surface-muted text-on-surface-muted border-border"
                        : fieldBorderClass(Boolean(fieldErrors.roomCategoryId))
                    }`}
                    iconClassName="w-4 h-4 right-3"
                  >
                    {isEditMode && lockedCategoryLabel ? (
                      <option value={form.roomCategoryId}>{lockedCategoryLabel}</option>
                    ) : (
                      <>
                        <option value="">
                          {availableCategories.length === 0
                            ? "No categories available for selected dates"
                            : "Select room category"}
                        </option>
                        {availableCategories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.code})
                          </option>
                        ))}
                      </>
                    )}
                  </Select>
                  {renderFieldError(fieldErrors.roomCategoryId, "err-rp-category")}
                </div>

                {/* Rate Plan Name */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rp-name" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
                    Rate Plan Name <span className="text-error">*</span>
                  </label>
                  <input
                    ref={nameRef}
                    id="rp-name"
                    type="text"
                    placeholder="Enter rate plan name (e.g., Standard Rack)"
                    aria-invalid={Boolean(fieldErrors.planName)}
                    value={form.planName}
                    onChange={(e) => {
                      clearFieldError("planName");
                      setForm((p) => ({ ...p, planName: e.target.value }));
                    }}
                    className={`h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border font-body text-body-md focus:outline-none ${fieldBorderClass(Boolean(fieldErrors.planName))}`}
                  />
                  {renderFieldError(fieldErrors.planName, "err-rp-name")}
                </div>

                {/* Weekday Base Rate */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rp-weekday" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
                    Weekday Base Rate (₹) <span className="text-error">*</span>
                  </label>
                  <input
                    ref={weekdayRef}
                    id="rp-weekday"
                    type="number"
                    min={1}
                    step="any"
                    placeholder="Enter weekday base rate (e.g., 6000)"
                    aria-invalid={Boolean(fieldErrors.weekdayRate)}
                    value={form.weekdayRate}
                    onChange={(e) => {
                      clearFieldError("weekdayRate");
                      setForm((p) => ({ ...p, weekdayRate: e.target.value }));
                    }}
                    className={`h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border font-body text-body-md tabular-nums focus:outline-none ${fieldBorderClass(Boolean(fieldErrors.weekdayRate))}`}
                  />
                  {renderFieldError(fieldErrors.weekdayRate, "err-rp-weekday")}
                </div>

                {/* Weekend Rate */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rp-weekend" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
                    Weekend Rate (Fri–Sun) (₹) <span className="text-error">*</span>
                  </label>
                  <input
                    ref={weekendRef}
                    id="rp-weekend"
                    type="number"
                    min={0}
                    step="any"
                    placeholder="Enter weekend rate (e.g., 7200)"
                    aria-invalid={Boolean(fieldErrors.weekendRate)}
                    value={form.weekendRate}
                    onChange={(e) => {
                      clearFieldError("weekendRate");
                      setForm((p) => ({ ...p, weekendRate: e.target.value }));
                    }}
                    className={`h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border font-body text-body-md tabular-nums focus:outline-none ${fieldBorderClass(Boolean(fieldErrors.weekendRate))}`}
                  />
                  {renderFieldError(fieldErrors.weekendRate, "err-rp-weekend")}
                </div>

                {/* Corporate Rate */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rp-corporate" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
                    Corporate Rate (₹)
                  </label>
                  <input
                    ref={corporateRef}
                    id="rp-corporate"
                    type="number"
                    min={0}
                    step="any"
                    placeholder="Enter corporate rate (optional)"
                    aria-invalid={Boolean(fieldErrors.corporateRate)}
                    value={form.corporateRate}
                    onChange={(e) => {
                      clearFieldError("corporateRate");
                      setForm((p) => ({ ...p, corporateRate: e.target.value }));
                    }}
                    className={`h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border font-body text-body-md tabular-nums focus:outline-none ${fieldBorderClass(Boolean(fieldErrors.corporateRate))}`}
                  />
                  {renderFieldError(fieldErrors.corporateRate, "err-rp-corporate")}
                </div>

                {/* Extra Bed / Adult Charge */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rp-extra" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
                    Extra Bed / Adult Charge (₹) <span className="text-error">*</span>
                  </label>
                  <input
                    ref={extraRef}
                    id="rp-extra"
                    type="number"
                    min={0}
                    step="any"
                    placeholder="Enter extra adult charge (e.g., 1200)"
                    aria-invalid={Boolean(fieldErrors.extraAdultCharge)}
                    value={form.extraAdultCharge}
                    onChange={(e) => {
                      clearFieldError("extraAdultCharge");
                      setForm((p) => ({ ...p, extraAdultCharge: e.target.value }));
                    }}
                    className={`h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border font-body text-body-md tabular-nums focus:outline-none ${fieldBorderClass(Boolean(fieldErrors.extraAdultCharge))}`}
                  />
                  {renderFieldError(fieldErrors.extraAdultCharge, "err-rp-extra")}
                </div>

                {/* Default Meal Plan */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rp-meal" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
                    Default Meal Plan <span className="text-error">*</span>
                  </label>
                  <Select
                    id="rp-meal"
                    aria-invalid={Boolean(fieldErrors.defaultMealPlan)}
                    value={form.defaultMealPlan}
                    onChange={(e) => {
                      clearFieldError("defaultMealPlan");
                      setForm((p) => ({ ...p, defaultMealPlan: e.target.value }));
                    }}
                    wrapperClassName="relative w-full"
                    className={`w-full pl-3 pr-9 ${fieldBorderClass(Boolean(fieldErrors.defaultMealPlan))}`}
                    iconClassName="w-4 h-4 right-3"
                  >
                    <option value="">Select default meal plan</option>
                    {mealPlanOptions.map((opt) => (
                      <option key={opt.id} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                    {form.defaultMealPlan &&
                    !mealPlanOptions.some(
                      (opt) => opt.value.toLowerCase() === form.defaultMealPlan.toLowerCase(),
                    ) ? (
                      <option value={form.defaultMealPlan}>
                        {form.defaultMealPlan.toUpperCase()}
                      </option>
                    ) : null}
                  </Select>
                  {renderFieldError(fieldErrors.defaultMealPlan, "err-rp-meal")}
                </div>
              </div>
            </section>

            <section className="flex flex-col gap-gutter-lg pt-gutter-md border-t border-border">
              <div>
                <h2 data-design-text-token="section-heading" className="font-section text-section-heading text-on-surface">
                  Seasonal Validity &amp; Status
                </h2>
                <p data-design-text-token="supporting-sm" className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                  Optional date window for peak/festival pricing.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rp-from" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
                    Effective From <span className="text-error">*</span>
                  </label>
                  <input
                    ref={fromRef}
                    id="rp-from"
                    type="date"
                    placeholder="Select start date"
                    aria-invalid={Boolean(fieldErrors.effectiveFrom)}
                    value={form.effectiveFrom}
                    onChange={(e) => handleDateChange("effectiveFrom", e.target.value)}
                    className={`h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border font-body text-body-md focus:outline-none ${fieldBorderClass(Boolean(fieldErrors.effectiveFrom))}`}
                  />
                  {renderFieldError(fieldErrors.effectiveFrom, "err-rp-from")}
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rp-to" data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
                    Effective Until <span className="text-error">*</span>
                  </label>
                  <input
                    ref={toRef}
                    id="rp-to"
                    type="date"
                    min={form.effectiveFrom || undefined}
                    placeholder="Select end date"
                    aria-invalid={Boolean(fieldErrors.effectiveUntil)}
                    value={form.effectiveUntil}
                    onChange={(e) => handleDateChange("effectiveUntil", e.target.value)}
                    className={`h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border font-body text-body-md focus:outline-none ${fieldBorderClass(Boolean(fieldErrors.effectiveUntil))}`}
                  />
                  {renderFieldError(fieldErrors.effectiveUntil, "err-rp-to")}
                </div>
              </div>
            </section>
          </form>
        </main>
      </div>

      {/* Top Toast */}
      {toast ? (
        <div
          id="rp-form-toast"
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

function AddEditRatePlanBoundary() {
  const searchParams = useSearchParams();
  const queryMode = (searchParams.get("mode") ?? "").toLowerCase();
  const queryId = searchParams.get("id") ?? "";
  const queryHotelId = searchParams.get("hotelId") ?? "";
  const initialEditRequested = queryMode === "edit" || Boolean(queryId);

  return (
    <RatePlanFormInner
      key={`${initialEditRequested ? "edit" : "add"}:${queryId}:${queryHotelId}`}
      queryId={queryId}
      queryHotelId={queryHotelId}
      initialEditRequested={initialEditRequested}
    />
  );
}

export default function AddEditRatePlanPage() {
  return (
    <Suspense fallback={null}>
      <AddEditRatePlanBoundary />
    </Suspense>
  );
}
