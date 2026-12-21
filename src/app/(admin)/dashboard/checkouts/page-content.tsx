"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { PaymentCategoryFields } from "@/components/ui/payment-category-fields";
import { type PaymentCategory } from "@/lib/payments/payment-tax";
import { evaluateCheckoutSchedule } from "@/lib/checkouts/schedule";
import { getRouteState, setRouteState } from "@/lib/navigation/clean-route-state";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";
import { addDaysIso, todayIsoDate } from "@/lib/rooms/rules";

type HotelOption = {
  id: string;
  name: string;
  code: string;
  checkOutTime: string;
};

type CategoryOption = {
  id: string;
  hotelId: string;
  name: string;
};

type CheckoutChargeItemDto = {
  id: string;
  chargeCode: string;
  chargeCategory: string;
  description: string;
  gstRate?: number;
  amount: number;
  folioStatus: string;
};

type CheckoutStayDto = {
  id: string;
  recordKind: "walk_in" | "allocation";
  bookingCode: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  hotelId: string;
  hotelName: string;
  categoryId: string;
  categoryName: string;
  roomId: string;
  roomNumber: string;
  roomFloor: string;
  roomStatus: string;
  sourceKey: string;
  sourceLabel: string;
  checkInDate: string;
  checkOutDate: string;
  expectedCheckoutTime24: string;
  expectedCheckoutTime12: string;
  expectedCheckoutTimeLabel: string;
  actualCheckInAt: string | null;
  actualCheckoutAt: string | null;
  inspectionKey: "cleared" | "inspecting" | "flagged" | "pending";
  inspectionLabel: string;
  inspectionTone: "success" | "warning" | "error" | "muted";
  inspectionRemarks: string | null;
  roomChargesTotal: number;
  miscChargesTotal: number;
  unpaidMiscTotal: number;
  advancePaid: number;
  finalTotalPayable: number;
  pendingBalance: number;
  pendingFolioLabel: string;
  folioKey: "pending" | "settled";
  paymentMode: string;
  paymentCategory?: PaymentCategory;
  gstApplicable?: boolean;
  stayStatus: "checked-in" | "checked-out";
  stayStatusLabel: string;
  miscCharges: CheckoutChargeItemDto[];
  actionMode: "settle_and_checkout" | "complete_checkout" | "view_details";
};

type CheckoutsWorkspaceResponse = {
  today: string;
  currentTime: string;
  hotels: HotelOption[];
  categories: CategoryOption[];
  departures: CheckoutStayDto[];
};

const INSPECTION_FILTER_OPTIONS = [
  { value: "all", label: "All Inspections" },
  { value: "cleared", label: "Cleared" },
  { value: "inspecting", label: "Inspecting" },
  { value: "flagged", label: "Issues Flagged" },
  { value: "pending", label: "Pending Audit" },
] as const;

const FOLIO_FILTER_OPTIONS = [
  { value: "all", label: "All Payment Statuses" },
  { value: "pending", label: "Pending Payment" },
  { value: "settled", label: "Settled" },
] as const;

const PAYMENT_MODE_OPTIONS = [
  { value: "upi", label: "UPI / QR" },
  { value: "edc", label: "Card / EDC" },
  { value: "cash", label: "Cash" },
] as const;

class ApiRequestError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

async function apiJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: "same-origin", cache: "no-store", ...options });
  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    data?: T;
    error?: { message?: string; details?: Array<{ message?: string }> };
  };
  if (!res.ok || !body?.ok || body.data === undefined) {
    let errMsg = body?.error?.message || "Request failed";
    if (Array.isArray(body?.error?.details) && body.error.details.length > 0) {
      errMsg = body.error.details[0]?.message || errMsg;
    }
    throw new ApiRequestError(errMsg, res.status);
  }
  return body.data;
}

function inspectionBadgeClass(tone: "success" | "warning" | "error" | "muted"): string {
  if (tone === "success") {
    return "inline-flex items-center px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm";
  }
  if (tone === "warning") {
    return "inline-flex items-center px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-supporting text-supporting-sm";
  }
  if (tone === "error") {
    return "inline-flex items-center px-2.5 py-1 rounded-full bg-error-container text-on-error-container font-supporting text-supporting-sm";
  }
  return "inline-flex items-center px-2.5 py-1 rounded-full bg-surface-muted text-on-surface-muted font-supporting text-supporting-sm";
}

function stayStatusBadgeClass(status: "checked-in" | "checked-out"): string {
  if (status === "checked-out") {
    return "inline-flex items-center px-2 py-0.5 rounded-full bg-surface-muted text-on-surface-muted font-supporting text-supporting-sm";
  }
  return "inline-flex items-center px-2 py-0.5 rounded-full bg-info-container text-on-info-container font-supporting text-supporting-sm";
}

function formatInr(value: number): string {
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

function formatDateShort(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatDateTimeDisplay(iso: string | null): string {
  if (!iso) return "—";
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

function currentIstTime24Client(): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const rawHour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const hour = rawHour === "24" ? "00" : rawHour.padStart(2, "0");
  const minute = (parts.find((p) => p.type === "minute")?.value ?? "00").padStart(2, "0");
  return `${hour}:${minute}`;
}

type CheckoutsContentProps = {
  pageMode?: "list" | "form";
  actionId?: string;
  actionRecordKind?: string;
  actionHotelId?: string;
};

export function CheckoutsContent({
  pageMode = "list",
  actionId = "",
  actionRecordKind = "",
  actionHotelId = "",
}: CheckoutsContentProps = {}) {
  const router = useRouter();

  const [serverToday, setServerToday] = useState(() => todayIsoDate());
  const [serverCurrentTime, setServerCurrentTime] = useState(() => currentIstTime24Client());
  const [hotels, setHotels] = useState<HotelOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [departures, setDepartures] = useState<CheckoutStayDto[]>([]);

  const [hotelFilter, setHotelFilter] = useState(actionHotelId);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [inspectionFilter, setInspectionFilter] = useState("all");
  const [folioFilter, setFolioFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);

  const [checkoutTarget, setCheckoutTarget] = useState<CheckoutStayDto | null>(null);
  const [paymentMode, setPaymentMode] = useState<"upi" | "edc" | "cash">("upi");
  const [paymentCategory, setPaymentCategory] = useState<PaymentCategory>("online");
  const [gstApplicable, setGstApplicable] = useState(true);
  const [taxExemptionReason, setTaxExemptionReason] = useState("");
  const [collectedAmount, setCollectedAmount] = useState("");
  const [inspectionAction, setInspectionAction] = useState<
    "keep" | "mark_passed" | "schedule_audit"
  >("keep");
  const [nextRoomStatus, setNextRoomStatus] = useState<"cleaning" | "maintenance">("cleaning");
  const [remarks, setRemarks] = useState("");
  const [scheduleConfirmed, setScheduleConfirmed] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSubmittingCheckout, setIsSubmittingCheckout] = useState(false);

  const showToast = useCallback((message: string, isError = false) => {
    setToast({ message, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (pageMode !== "list") return;
    const message = getRouteState<{ message?: string }>("checkout-action-toast").message;
    if (!message) return;
    setRouteState("checkout-action-toast", {});
    const timer = setTimeout(() => showToast(message), 0);
    return () => clearTimeout(timer);
  }, [pageMode, showToast]);

  const prepareCheckoutForm = useCallback((stay: CheckoutStayDto) => {
    setCheckoutTarget(stay);
    setModalError(null);
    const preferredMode =
      stay.paymentMode === "edc" || stay.paymentMode === "cash" ? stay.paymentMode : "upi";
    setPaymentMode(preferredMode);
    const stayCategory: PaymentCategory =
      stay.paymentCategory === "offline" ? "offline" : "online";
    setPaymentCategory(stayCategory);
    setGstApplicable(stay.gstApplicable ?? true);
    setTaxExemptionReason("");
    setCollectedAmount(stay.pendingBalance > 0 ? String(Math.round(stay.pendingBalance)) : "0");
    setInspectionAction(stay.inspectionKey === "cleared" ? "keep" : "mark_passed");
    setNextRoomStatus("cleaning");
    setRemarks("");
    setScheduleConfirmed(false);
  }, []);

  const fetchCheckouts = useCallback(async () => {
    const params = new URLSearchParams();
    if (hotelFilter && hotelFilter !== "all") params.set("hotelId", hotelFilter);
    if (categoryFilter !== "all") params.set("categoryId", categoryFilter);
    if (inspectionFilter !== "all") params.set("inspection", inspectionFilter);
    if (folioFilter !== "all") params.set("folioStatus", folioFilter);
    if (searchQuery.trim()) params.set("q", searchQuery.trim());

    const qs = params.toString();
    return apiJson<CheckoutsWorkspaceResponse>(`/api/checkouts${qs ? `?${qs}` : ""}`);
  }, [hotelFilter, categoryFilter, inspectionFilter, folioFilter, searchQuery]);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const data = await fetchCheckouts();
      if (data.today) setServerToday(data.today);
      if (data.currentTime) setServerCurrentTime(data.currentTime);
      setHotels(data.hotels);
      setCategories(data.categories);
      setDepartures(data.departures);
      if (!hotelFilter && data.hotels.length > 0) {
        setHotelFilter(pickDefaultVConventionHotelId(data.hotels));
      }
    } catch (err: unknown) {
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setErrorBanner(err instanceof Error ? err.message : "Failed to load checkouts.");
    } finally {
      setLoading(false);
    }
  }, [fetchCheckouts, router, hotelFilter]);

  useEffect(() => {
    let cancelled = false;
    void fetchCheckouts()
      .then((data) => {
        if (cancelled) return;
        setErrorBanner(null);
        if (data.today) setServerToday(data.today);
        if (data.currentTime) setServerCurrentTime(data.currentTime);
        setHotels(data.hotels);
        setCategories(data.categories);
        setDepartures(data.departures);
        if (pageMode === "form" && actionId) {
          const target = data.departures.find(
            (stay) => stay.id === actionId && stay.recordKind === actionRecordKind,
          );
          if (target) {
            prepareCheckoutForm(target);
          } else {
            setErrorBanner("Checkout record not found.");
          }
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiRequestError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setErrorBanner(err instanceof Error ? err.message : "Failed to load checkouts.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchCheckouts, router, pageMode, actionId, actionRecordKind, prepareCheckoutForm]);

  const hotelNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const hotel of hotels) {
      map.set(hotel.id, hotel.name);
    }
    return map;
  }, [hotels]);

  const defaultHotelId = useMemo(
    () => pickDefaultVConventionHotelId(hotels),
    [hotels],
  );

  const hotelScopedCategories = useMemo(() => {
    const activeHotelId = hotelFilter || defaultHotelId;
    if (!activeHotelId) {
      return categories;
    }
    return categories.filter((c) => c.hotelId === activeHotelId);
  }, [categories, hotelFilter, defaultHotelId]);

  const subtitleHotelName = useMemo(() => {
    const activeHotelId = hotelFilter || defaultHotelId;
    if (activeHotelId) {
      const match = hotels.find((h) => h.id === activeHotelId);
      if (match) return displayHotelName(match.name);
    }
    return "VConvention";
  }, [hotels, hotelFilter, defaultHotelId]);

  const hasActiveFilters = Boolean(
    (defaultHotelId && hotelFilter !== "" && hotelFilter !== defaultHotelId) ||
      categoryFilter !== "all" ||
      inspectionFilter !== "all" ||
      folioFilter !== "all" ||
      searchQuery.trim() !== "",
  );

  function handleResetFilters() {
    setHotelFilter(defaultHotelId);
    setCategoryFilter("all");
    setInspectionFilter("all");
    setFolioFilter("all");
    setSearchQuery("");
    setPage(1);
  }

  const totalPages = Math.max(1, Math.ceil(departures.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedDepartures = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return departures.slice(start, start + pageSize);
  }, [departures, safePage, pageSize]);

  const checkoutScheduleValidation = useMemo(() => {
    if (!checkoutTarget) {
      return {
        allowed: false,
        canOverride: false,
        kind: "none" as const,
        message: null as string | null,
      };
    }
    return evaluateCheckoutSchedule({
      scheduledCheckOutDate: checkoutTarget.checkOutDate,
      hotelCheckOutTime: checkoutTarget.expectedCheckoutTime24,
      today: serverToday,
      nowTime24: serverCurrentTime,
    });
  }, [checkoutTarget, serverToday, serverCurrentTime]);

  const isCheckoutReadyToSubmit =
    checkoutScheduleValidation.allowed ||
    (checkoutScheduleValidation.canOverride && scheduleConfirmed);

  async function handleConfirmCheckout() {
    if (!checkoutTarget || isSubmittingCheckout) return;
    setModalError(null);

    if (!isCheckoutReadyToSubmit) {
      setModalError(
        checkoutScheduleValidation.kind === "past"
          ? (checkoutScheduleValidation.message ??
            "Scheduled checkout date has passed. Extend stay or update the booking checkout date.")
          : "Please click Yes to confirm checkout before proceeding.",
      );
      return;
    }

    const requiresSettlement = checkoutTarget.pendingBalance > 0.01;
    const parsedAmount = Number(collectedAmount || "0");

    if (requiresSettlement) {
      if (!Number.isFinite(parsedAmount) || parsedAmount + 0.01 < checkoutTarget.pendingBalance) {
        setModalError(
          `Please collect the full pending payment balance of ${formatInr(checkoutTarget.pendingBalance)} before completing checkout.`,
        );
        return;
      }
    }

    setIsSubmittingCheckout(true);
    try {
      const res = await apiJson<{
        checkedOut: {
          bookingCode: string;
          guestName: string;
          roomNumber: string;
          nextRoomStatus: string;
        };
      }>("/api/checkouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recordKind: checkoutTarget.recordKind,
          recordId: checkoutTarget.id,
          collectBalance: requiresSettlement,
          collectedAmount: requiresSettlement ? parsedAmount : 0,
          paymentMode,
          paymentCategory,
          gstApplicable,
          taxExemptionReason: !gstApplicable ? taxExemptionReason.trim() || null : null,
          inspectionAction,
          nextRoomStatus,
          confirmScheduleOverride:
            checkoutScheduleValidation.canOverride &&
            !checkoutScheduleValidation.allowed &&
            scheduleConfirmed,
          remarks: remarks.trim() || undefined,
        }),
      });

      const statusText =
        res.checkedOut.nextRoomStatus === "cleaning"
          ? "marked for cleaning & inspection"
          : "marked for maintenance";
      setRouteState("checkout-action-toast", {
        message: `${res.checkedOut.guestName} (${res.checkedOut.bookingCode}) checked out • Room ${res.checkedOut.roomNumber} ${statusText}.`,
      });
      router.push("/dashboard/checkouts");
    } catch (err: unknown) {
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setModalError(err instanceof Error ? err.message : "Failed to complete checkout.");
    } finally {
      setIsSubmittingCheckout(false);
    }
  }

  return (
    <>
      <main
      className={
        pageMode === "form"
          ? "hidden"
          : "flex-1 p-gutter-xl pb-24 flex flex-col gap-gutter-xl"
      }
    >
      <div className="sticky top-16 z-10 -mx-gutter-xl -mt-gutter-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-lg border-b border-border bg-surface/95 px-gutter-xl py-gutter-md backdrop-blur-sm">
        <div className="flex flex-col gap-gutter-xs">
          <h1 data-design-text-token="page-title" className="font-title text-page-title text-on-surface">
            Checkouts
          </h1>
          <p
            data-design-text-token="body-md"
            className="font-body text-body-md text-on-surface-muted"
          >
            {`Active guest stays and departures for ${subtitleHotelName} with room inspection and payment settlement.`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => router.push("/dashboard/invoices")}
          className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted cursor-pointer"
        >
          <svg
            className="w-4 h-4 text-on-surface-muted"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" x2="8" y1="13" y2="13" />
            <line x1="16" x2="8" y1="17" y2="17" />
            <line x1="10" x2="8" y1="9" y2="9" />
          </svg>
          <span data-design-text-token="label-md" className="font-label text-label-md">
            {"View Invoices"}
          </span>
        </button>
      </div>

      {errorBanner ? (
        <div
          role="alert"
          className="px-gutter-lg py-gutter-md rounded-control border border-error/30 bg-error-container text-on-error-container font-body text-body-md flex items-center justify-between gap-gutter-md"
        >
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => void loadWorkspace()}
            className="px-3 py-1 rounded-control border border-error/30 bg-surface-card text-on-surface font-label text-label-md hover:bg-surface-muted cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : null}

      <section
        aria-label="Active Stays for Checkout"
        className="bg-surface-card border border-border rounded-card overflow-visible"
      >
        <div className="p-gutter-xl border-b border-border flex flex-wrap items-center gap-gutter-md">
          <div className="relative flex-1 min-w-[220px]">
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
              placeholder="Search booking ID, guest, or room..."
              aria-label="Search departures"
              className="h-10 pl-9 pr-gutter-md w-full rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div className="flex flex-wrap items-center gap-gutter-md">
            <Select
              aria-label="Filter by Hotel or Organization"
              value={hotelFilter}
              onChange={(e) => {
                const nextHotel = e.target.value;
                setHotelFilter(nextHotel);
                if (
                  nextHotel !== "all" &&
                  categoryFilter !== "all" &&
                  !categories.some((c) => c.id === categoryFilter && c.hotelId === nextHotel)
                ) {
                  setCategoryFilter("all");
                }
                setPage(1);
              }}
              wrapperClassName="relative inline-flex items-center shrink-0"
              className="pl-3 pr-9 w-auto whitespace-nowrap"
              iconClassName="w-4 h-4 right-3"
            >
              {hotels.length === 0 ? (
                <option value="">{"VConvention"}</option>
              ) : (
                hotels.map((hotel) => (
                  <option key={hotel.id} value={hotel.id}>
                    {displayHotelName(hotel.name)}
                  </option>
                ))
              )}
            </Select>
            <Select
              aria-label="Filter by Room Category"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="pl-3 pr-9"
              iconClassName="w-4 h-4 right-3"
            >
              <option value="all">{"All Categories"}</option>
              {hotelScopedCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {hotelFilter === "all" && hotels.length > 1
                    ? `${cat.name} (${hotelNameById.get(cat.hotelId) ?? "Hotel"})`
                    : cat.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by Room Inspection"
              value={inspectionFilter}
              onChange={(e) => {
                setInspectionFilter(e.target.value);
                setPage(1);
              }}
              className="pl-3 pr-9"
              iconClassName="w-4 h-4 right-3"
            >
              {INSPECTION_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by Payment Status"
              value={folioFilter}
              onChange={(e) => {
                setFolioFilter(e.target.value);
                setPage(1);
              }}
              className="pl-3 pr-9"
              iconClassName="w-4 h-4 right-3"
            >
              {FOLIO_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center justify-center h-10 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md whitespace-nowrap cursor-pointer"
              >
                {"Reset Filters"}
              </button>
            ) : null}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface border-b border-border">
              <tr>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Booking ID"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Category & Room"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Guest & Source"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Expected Checkout"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Room Inspection"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Pending Payment"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap text-center"
                >
                  {"Action"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 px-gutter-lg text-center font-body text-body-md text-on-surface-muted"
                  >
                    Loading active stays &amp; departures...
                  </td>
                </tr>
              ) : paginatedDepartures.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 px-gutter-lg text-center font-body text-body-md text-on-surface-muted"
                  >
                    No stays found matching your filters.
                  </td>
                </tr>
              ) : (
                paginatedDepartures.map((item) => (
                  <tr key={`${item.recordKind}:${item.id}`} className="hover:bg-surface">
                    <td className="py-gutter-md px-gutter-lg font-label text-label-md text-primary tabular-nums whitespace-nowrap">
                      <div>{item.bookingCode}</div>
                      <div className="mt-1">
                        <span className={stayStatusBadgeClass(item.stayStatus)}>
                          {item.stayStatusLabel}
                        </span>
                      </div>
                    </td>
                    <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                      <p className="font-label text-label-md text-primary">
                        {`${item.categoryName} • Room ${item.roomNumber}`}
                      </p>
                      <p className="font-supporting text-supporting-sm text-on-surface-muted">
                        {item.hotelName}
                      </p>
                    </td>
                    <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                      <p className="font-label text-label-md text-on-surface">{item.guestName}</p>
                      <p className="font-supporting text-supporting-sm text-on-surface-muted">
                        {`${item.sourceLabel} • ${formatDateShort(item.checkInDate)} → ${formatDateShort(item.checkOutDate)}`}
                      </p>
                    </td>
                    <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                      {item.expectedCheckoutTimeLabel}
                    </td>
                    <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                      <span className={inspectionBadgeClass(item.inspectionTone)}>
                        {item.inspectionLabel}
                      </span>
                    </td>
                    <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                      <p className="font-label text-label-md text-on-surface tabular-nums">
                        {item.pendingFolioLabel}
                      </p>
                      <p className="font-supporting text-supporting-sm text-on-surface-muted tabular-nums">
                        {`Total ${formatInr(item.finalTotalPayable)} • Paid ${formatInr(item.advancePaid)}`}
                      </p>
                    </td>
                    <td className="py-gutter-md px-gutter-lg text-center whitespace-nowrap">
                      <div className="inline-flex items-center justify-center">
                        {item.actionMode === "view_details" ? (
                          <button
                            type="button"
                            onClick={() => {
                              setRouteState("checkout-details", { id: item.id });
                              router.push("/dashboard/checkouts/details");
                            }}
                            className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 cursor-pointer"
                          >
                            {"View Details"}
                          </button>
                        ) : item.actionMode === "settle_and_checkout" ? (
                          <button
                            type="button"
                            onClick={() => {
                              const params = new URLSearchParams({
                                id: item.id,
                                recordKind: item.recordKind,
                                hotelId: item.hotelId,
                              });
                              router.push(`/dashboard/checkouts/complete?${params.toString()}`);
                            }}
                            className="h-8 px-gutter-md rounded-control bg-primary text-on-primary hover:bg-primary-hover font-supporting text-supporting-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 cursor-pointer"
                          >
                            {"Settle & Checkout"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              const params = new URLSearchParams({
                                id: item.id,
                                recordKind: item.recordKind,
                                hotelId: item.hotelId,
                              });
                              router.push(`/dashboard/checkouts/complete?${params.toString()}`);
                            }}
                            className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 cursor-pointer"
                          >
                            {"Complete Checkout"}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          page={safePage}
          pageSize={pageSize}
          pageSizeOptions={[5, 10, 15, 20]}
          totalItems={departures.length}
          onPageChange={setPage}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          }}
          itemLabel="stays"
        />
      </section>
      </main>

      {pageMode === "form" && checkoutTarget ? (
        <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
            <div>
              <h1 className="font-title text-page-title text-on-surface">
                {checkoutTarget.actionMode === "settle_and_checkout"
                  ? "Settle Payment & Complete Checkout"
                  : "Complete Guest Checkout"}
              </h1>
              <p className="mt-1 font-body text-body-md text-on-surface-muted">
                {`${checkoutTarget.bookingCode} • ${checkoutTarget.guestName} • Room ${checkoutTarget.roomNumber} • ${checkoutTarget.hotelName}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => router.push("/dashboard/checkouts")}
              className="h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md cursor-pointer"
            >
              Back to Checkouts
            </button>
          </div>

          <section className="bg-surface-card border border-border rounded-card overflow-hidden">
            <div className="p-gutter-xl flex flex-col gap-gutter-lg">
              <div className="p-gutter-md rounded-control bg-surface border border-border flex flex-col gap-2 text-body-md">
                <div className="flex items-center justify-between">
                  <span className="text-on-surface-muted">Room Tariff &amp; Taxes</span>
                  <span className="font-label text-label-md text-on-surface tabular-nums">
                    {formatInr(checkoutTarget.roomChargesTotal)}
                  </span>
                </div>
                {checkoutTarget.miscCharges.length > 0 ? (
                  checkoutTarget.miscCharges.map((ch) => (
                    <div key={ch.id} className="flex items-center justify-between text-supporting-sm">
                      <span className="text-on-surface-muted">
                        {`${ch.chargeCategory}: ${ch.description} (${
                          ch.gstRate && ch.gstRate > 0 ? `incl. ${ch.gstRate}% GST • ` : ""
                        }${ch.folioStatus})`}
                      </span>
                      <span className="font-label text-on-surface tabular-nums">
                        {formatInr(ch.amount)}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="flex items-center justify-between">
                    <span className="text-on-surface-muted">Miscellaneous Charges</span>
                    <span className="font-body text-on-surface-muted tabular-nums">₹0</span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-on-surface-muted">Advance / Prepaid Received</span>
                  <span className="font-label text-label-md text-on-success-container tabular-nums">
                    {`-${formatInr(checkoutTarget.advancePaid)}`}
                  </span>
                </div>
                <div className="pt-2 border-t border-border flex items-center justify-between">
                  <span className="font-label text-label-md text-on-surface">
                    Final Balance Due
                  </span>
                  <span className="font-label text-label-md text-primary tabular-nums">
                    {formatInr(checkoutTarget.pendingBalance)}
                  </span>
                </div>
              </div>

              {checkoutTarget.pendingBalance > 0.01 ? (
                <div className="flex flex-col gap-gutter-md">
                  <PaymentCategoryFields
                    idPrefix="checkout"
                    lockCategory
                    paymentCategory={paymentCategory}
                    gstApplicable={gstApplicable}
                    taxExemptionReason={taxExemptionReason}
                    onPaymentCategoryChange={setPaymentCategory}
                    onGstApplicableChange={setGstApplicable}
                    onTaxExemptionReasonChange={setTaxExemptionReason}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="checkout-pay-mode"
                      className="font-label text-label-md text-on-surface"
                    >
                      Settlement Payment Mode <span className="text-error">*</span>
                    </label>
                    <Select
                      id="checkout-pay-mode"
                      aria-label="Settlement Payment Mode"
                      value={paymentMode}
                      onChange={(e) => setPaymentMode(e.target.value as "upi" | "edc" | "cash")}
                      wrapperClassName="relative w-full"
                      className="w-full pl-3 pr-9"
                      iconClassName="w-4 h-4 right-3"
                    >
                      {PAYMENT_MODE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="checkout-pay-amount"
                      className="font-label text-label-md text-on-surface"
                    >
                      Settlement Amount (₹) <span className="text-error">*</span>
                    </label>
                    <input
                      id="checkout-pay-amount"
                      type="number"
                      min={Math.round(checkoutTarget.pendingBalance)}
                      value={collectedAmount}
                      onChange={(e) => setCollectedAmount(e.target.value)}
                      placeholder="Enter settlement amount"
                      className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                  </div>
                </div>
              ) : null}

              <div className="grid grid-cols-1 sm:grid-cols-2 items-end gap-gutter-md">
                <div className="flex min-w-0 flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="checkout-inspection-action"
                      className="font-label text-label-md text-on-surface whitespace-nowrap"
                    >
                      Checkout Inspection
                    </label>
                    <span className="truncate rounded-full bg-surface-muted px-2 py-0.5 font-supporting text-[11px] text-on-surface-muted">
                      {checkoutTarget.inspectionLabel}
                    </span>
                  </div>
                  <Select
                    id="checkout-inspection-action"
                    aria-label="Checkout Inspection Action"
                    value={inspectionAction}
                    onChange={(e) =>
                      setInspectionAction(
                        e.target.value as "keep" | "mark_passed" | "schedule_audit",
                      )
                    }
                    wrapperClassName="relative w-full"
                    className="w-full pl-3 pr-9"
                    iconClassName="w-4 h-4 right-3"
                  >
                    <option value="mark_passed">Mark Inspection Cleared</option>
                    <option value="schedule_audit">Queue Checkout Audit</option>
                    <option value="keep">Keep Current Status</option>
                  </Select>
                </div>
                <div className="flex min-w-0 flex-col gap-1.5">
                  <label
                    htmlFor="checkout-next-room-status"
                    className="font-label text-label-md text-on-surface whitespace-nowrap"
                  >
                    Room Status After Checkout
                  </label>
                  <Select
                    id="checkout-next-room-status"
                    aria-label="Room Status After Checkout"
                    value={nextRoomStatus}
                    onChange={(e) =>
                      setNextRoomStatus(e.target.value as "cleaning" | "maintenance")
                    }
                    wrapperClassName="relative w-full"
                    className="w-full pl-3 pr-9"
                    iconClassName="w-4 h-4 right-3"
                  >
                    <option value="cleaning">Cleaning / Inspection</option>
                    <option value="maintenance">Maintenance Required</option>
                  </Select>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="checkout-remarks"
                  className="font-label text-label-md text-on-surface"
                >
                  Checkout Remarks (Optional)
                </label>
                <input
                  id="checkout-remarks"
                  type="text"
                  maxLength={300}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Enter keycard return or payment settlement note..."
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              {checkoutScheduleValidation.message ? (
                <div
                  role="alert"
                  className="px-gutter-md py-3 rounded-control border border-warning/30 bg-warning-container text-on-warning-container font-supporting text-supporting-sm flex flex-col gap-2.5"
                >
                  <p>{checkoutScheduleValidation.message}</p>
                  {checkoutScheduleValidation.canOverride ? (
                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      <button
                        type="button"
                        disabled={scheduleConfirmed || isSubmittingCheckout}
                        onClick={() => {
                          setModalError(null);
                          setScheduleConfirmed(true);
                        }}
                        className="h-8 px-gutter-md rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-supporting-sm disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {scheduleConfirmed ? "Confirmed ✓" : "Yes, Proceed"}
                      </button>
                      {!scheduleConfirmed ? (
                        <button
                          type="button"
                          disabled={isSubmittingCheckout}
                          onClick={() => router.push("/dashboard/checkouts")}
                          className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-supporting-sm cursor-pointer"
                        >
                          No
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {modalError ? (
                <p
                  role="alert"
                  className="px-gutter-md py-2 rounded-control bg-error-container text-on-error-container font-supporting text-supporting-sm"
                >
                  {modalError}
                </p>
              ) : null}
            </div>

            <div className="px-gutter-xl py-gutter-lg border-t border-border bg-surface flex flex-wrap items-center justify-end gap-gutter-md">
              <button
                type="button"
                disabled={isSubmittingCheckout}
                onClick={() => router.push("/dashboard/checkouts")}
                className="h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md cursor-pointer"
              >
                Cancel
              </button>
              {checkoutScheduleValidation.kind === "past" ? (
                <>
                  <PermissionGate
                    permission="stay_extensions.view"
                    hotelId={checkoutTarget.hotelId}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const suggestedDate =
                          serverToday > checkoutTarget.checkOutDate
                            ? serverCurrentTime >= checkoutTarget.expectedCheckoutTime24
                              ? addDaysIso(serverToday, 1)
                              : serverToday
                            : addDaysIso(checkoutTarget.checkOutDate, 1);
                        setRouteState("stay-extension-prefill", {
                          hotelId: checkoutTarget.hotelId,
                          categoryId: checkoutTarget.categoryId,
                          bookingKind: checkoutTarget.recordKind,
                          bookingId: checkoutTarget.id,
                          bookingCode: checkoutTarget.bookingCode,
                          guestName: checkoutTarget.guestName,
                          roomNumber: checkoutTarget.roomNumber,
                          requestedCheckoutDate: suggestedDate,
                        });
                        router.push("/dashboard/stay-extensions/create");
                      }}
                      className="h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md cursor-pointer"
                    >
                      Extend Stay
                    </button>
                  </PermissionGate>
                  <PermissionGate
                    permission={["all_reservations.update", "reservations_check_in.update"]}
                    hotelId={checkoutTarget.hotelId}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const id = checkoutTarget.id;
                        setCheckoutTarget(null);
                        router.push(`/dashboard/edit-reservation?id=${encodeURIComponent(id)}`);
                      }}
                      className="h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md cursor-pointer"
                    >
                      Update Booking Date
                    </button>
                  </PermissionGate>
                </>
              ) : null}
              <button
                type="button"
                disabled={isSubmittingCheckout || !isCheckoutReadyToSubmit}
                onClick={() => void handleConfirmCheckout()}
                className="h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                {isSubmittingCheckout
                  ? "Processing..."
                  : checkoutTarget.actionMode === "settle_and_checkout"
                    ? "Settle & Complete Checkout"
                    : "Confirm Checkout"}
              </button>
            </div>
          </section>
        </main>
      ) : null}

      {pageMode === "form" && !checkoutTarget ? (
        <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
            <div>
              <h1 className="font-title text-page-title text-on-surface">Complete Guest Checkout</h1>
              <p className="mt-1 font-body text-body-md text-on-surface-muted">
                {loading ? "Loading the selected stay..." : errorBanner ?? "Checkout record not found."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => router.push("/dashboard/checkouts")}
              className="h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md cursor-pointer"
            >
              Back to Checkouts
            </button>
          </div>
        </main>
      ) : null}

      {toast ? (
        <div
          id="checkouts-toast"
          role="status"
          aria-live="polite"
          style={
            toast.isError
              ? undefined
              : {
                  backgroundColor: "#DCFCE7",
                  color: "#166534",
                  borderColor: "#86EFAC",
                }
          }
          className={`fixed top-5 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-50 px-gutter-lg py-gutter-md rounded-control border shadow-lg font-label text-label-md flex items-center gap-2 ${
            toast.isError
              ? "bg-error-container text-on-error-container border-error/30"
              : ""
          }`}
        >
          {!toast.isError ? (
            <svg
              style={{ color: "#16A34A" }}
              className="w-4 h-4 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          ) : null}
          <span>{toast.message}</span>
        </div>
      ) : null}
    </>
  );
}
