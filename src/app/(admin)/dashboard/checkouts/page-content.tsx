"use client";

"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { todayIsoDate } from "@/lib/rooms/rules";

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

function formatTime24To12(time24: string): string {
  const [hRaw, mRaw] = time24.split(":");
  const h24 = Number(hRaw);
  const mins = (mRaw ?? "00").slice(0, 2).padStart(2, "0");
  if (!Number.isFinite(h24)) return time24;
  const meridiem = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mins} ${meridiem}`;
}
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";

type CheckoutReservation = {
  id: string;
  bookingCode: string;
  guestName: string;
  hotelId: string;
  hotelName: string;
  roomNumber: string;
  categoryName: string;
  checkInDate: string;
  checkOutDate: string;
  totalPayable: number;
  advanceAmount: number;
  dueAmount: number;
  paymentLabel: string;
  status: string;
};

const INR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export function CheckoutsContent() {
  const router = useRouter();

  const [serverToday, setServerToday] = useState(() => todayIsoDate());
  const [serverCurrentTime, setServerCurrentTime] = useState(() => currentIstTime24Client());
  const [hotels, setHotels] = useState<HotelOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [departures, setDepartures] = useState<CheckoutStayDto[]>([]);

  const [hotelFilter, setHotelFilter] = useState("all");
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
  const [collectedAmount, setCollectedAmount] = useState("");
  const [inspectionAction, setInspectionAction] = useState<
    "keep" | "mark_passed" | "schedule_audit"
  >("keep");
  const [nextRoomStatus, setNextRoomStatus] = useState<"cleaning" | "maintenance">("cleaning");
  const [remarks, setRemarks] = useState("");
  const [scheduleConfirmed, setScheduleConfirmed] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSubmittingCheckout, setIsSubmittingCheckout] = useState(false);

  const [detailsTarget, setDetailsTarget] = useState<CheckoutStayDto | null>(null);

  const showToast = useCallback((message: string, isError = false) => {
    setToast({ message, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const fetchCheckouts = useCallback(async () => {
    const params = new URLSearchParams();
    if (hotelFilter !== "all") params.set("hotelId", hotelFilter);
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
    } catch (err: unknown) {
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setErrorBanner(err instanceof Error ? err.message : "Failed to load checkouts.");
    } finally {
      setLoading(false);
    }
  }, [fetchCheckouts, router]);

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
  }, [fetchCheckouts, router]);

  const hotelNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const hotel of hotels) {
      map.set(hotel.id, hotel.name);
    }
    return map;
  }, [hotels]);

  const hotelScopedCategories = useMemo(() => {
    if (hotelFilter === "all") {
      return categories;
    }
    return categories.filter((c) => c.hotelId === hotelFilter);
  }, [categories, hotelFilter]);

  const subtitleHotelName = useMemo(() => {
    if (hotelFilter !== "all") {
      const match = hotels.find((h) => h.id === hotelFilter);
      if (match) return match.name;
    }
    return "All Hotels & Organizations";
  }, [hotels, hotelFilter]);

  const hasActiveFilters = Boolean(
    hotelFilter !== "all" ||
      categoryFilter !== "all" ||
      inspectionFilter !== "all" ||
      folioFilter !== "all" ||
      searchQuery.trim() !== "",
  );

  function handleResetFilters() {
    setHotelFilter("all");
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

  function openCheckoutModal(stay: CheckoutStayDto) {
    setCheckoutTarget(stay);
    setModalError(null);
    const preferredMode =
      stay.paymentMode === "edc" || stay.paymentMode === "cash" ? stay.paymentMode : "upi";
    setPaymentMode(preferredMode);
    setCollectedAmount(stay.pendingBalance > 0 ? String(Math.round(stay.pendingBalance)) : "0");
    setInspectionAction(stay.inspectionKey === "cleared" ? "keep" : "mark_passed");
    setNextRoomStatus("cleaning");
    setRemarks("");
    setScheduleConfirmed(false);
  }

  const checkoutScheduleValidation = useMemo(() => {
    if (!checkoutTarget) {
      return { allowed: false, kind: "none" as const, message: null as string | null };
    }
    const nowTime12 = formatTime24To12(serverCurrentTime);
    if (serverToday < checkoutTarget.checkOutDate) {
      return {
        allowed: false,
        kind: "early" as const,
        message: `Scheduled checkout date & time is ${formatDateShort(checkoutTarget.checkOutDate)} • ${checkoutTarget.expectedCheckoutTime12}, while today is ${formatDateShort(serverToday)} (${nowTime12}). This is not the scheduled checkout time. Are you sure you want to checkout?`,
      };
    }
    if (
      serverToday === checkoutTarget.checkOutDate &&
      serverCurrentTime < checkoutTarget.expectedCheckoutTime24
    ) {
      return {
        allowed: false,
        kind: "early_time" as const,
        message: `Scheduled checkout time is ${checkoutTarget.expectedCheckoutTime12} on ${formatDateShort(checkoutTarget.checkOutDate)}, while current time is ${nowTime12}. This is not the scheduled checkout time. Are you sure you want to checkout?`,
      };
    }
    if (serverToday > checkoutTarget.checkOutDate) {
      return {
        allowed: false,
        kind: "past" as const,
        message: `Scheduled checkout date & time was ${formatDateShort(checkoutTarget.checkOutDate)} • ${checkoutTarget.expectedCheckoutTime12}, while today is ${formatDateShort(serverToday)} (${nowTime12}). Are you sure you want to checkout?`,
      };
    }
    return { allowed: true, kind: "match" as const, message: null as string | null };
  }, [checkoutTarget, serverToday, serverCurrentTime]);

  const isCheckoutReadyToSubmit = checkoutScheduleValidation.allowed || scheduleConfirmed;

  async function handleConfirmCheckout() {
    if (!checkoutTarget || isSubmittingCheckout) return;
    setModalError(null);

    if (!isCheckoutReadyToSubmit) {
      setModalError("Please click Yes to confirm checkout before proceeding.");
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
          inspectionAction,
          nextRoomStatus,
          confirmScheduleOverride: !checkoutScheduleValidation.allowed && scheduleConfirmed,
          remarks: remarks.trim() || undefined,
        }),
      });

      const statusText =
        res.checkedOut.nextRoomStatus === "cleaning"
          ? "marked for cleaning & inspection"
          : "marked for maintenance";
      setCheckoutTarget(null);
      await loadWorkspace();
      showToast(
        `${res.checkedOut.guestName} (${res.checkedOut.bookingCode}) checked out • Room ${res.checkedOut.roomNumber} ${statusText}.`,
      );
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

  const [rows, setRows] = useState<CheckoutReservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [folioFilter, setFolioFilter] = useState<"all" | "pending" | "settled">("all");

  const dialogRef = useRef<HTMLDialogElement>(null);
  const [activeTarget, setActiveTarget] = useState<CheckoutReservation | null>(null);
  const [collectAmount, setCollectAmount] = useState("");
  const [method, setMethod] = useState<"upi" | "debit_card" | "credit_card" | "cash">("upi");
  const [reference, setReference] = useState("");
  const [receivedBy, setReceivedBy] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadDepartures = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/reservations?status=checked-in", {
        credentials: "same-origin",
        cache: "no-store",
      });
      const body = (await response.json()) as {
        ok?: boolean;
        data?: { reservations: CheckoutReservation[] };
        error?: { message?: string };
      };
      if (!response.ok || !body.ok || !body.data) {
        throw new Error(body.error?.message || "Unable to load active check-ins for checkout.");
      }
      setRows(body.data.reservations);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load checkout records.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetch("/api/reservations?status=checked-in", {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then(async (response) => {
        const body = (await response.json()) as {
          ok?: boolean;
          data?: { reservations: CheckoutReservation[] };
          error?: { message?: string };
        };
        if (!response.ok || !body.ok || !body.data) {
          throw new Error(body.error?.message || "Unable to load active check-ins for checkout.");
        }
        if (active) {
          setRows(body.data.reservations);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Unable to load checkout records.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesQuery =
        !query ||
        `${row.bookingCode} ${row.guestName} ${row.roomNumber} ${row.hotelName}`
          .toLowerCase()
          .includes(query);
      if (!matchesQuery) return false;
      if (folioFilter === "pending") return row.dueAmount > 0.01;
      if (folioFilter === "settled") return row.dueAmount <= 0.01;
      return true;
    });
  }, [rows, search, folioFilter]);

  function openSettleDialog(row: CheckoutReservation) {
    setActiveTarget(row);
    setCollectAmount(row.dueAmount > 0 ? String(row.dueAmount) : "0");
    setMethod("upi");
    setReference("");
    setReceivedBy("");
    setError(null);
    dialogRef.current?.showModal();
  }

  async function completeCheckout(reservationId: string) {
    const response = await fetch(`/api/reservations/${encodeURIComponent(reservationId)}`, {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "checked-out" }),
    });
    const body = (await response.json()) as { ok?: boolean; error?: { message?: string } };
    if (!response.ok || !body.ok) {
      throw new Error(body.error?.message || "Unable to complete checkout.");
    }
  }

  async function handleSettleAndCheckout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeTarget) return;

    const amount = Number(collectAmount || "0");
    if (!Number.isFinite(amount) || amount < 0) {
      setError("Enter a valid payment amount.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      if (amount > 0) {
        const payRes = await fetch("/api/payments", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hotelId: activeTarget.hotelId,
            bookingCode: activeTarget.bookingCode,
            guestName: activeTarget.guestName,
            paymentType: method === "cash" ? "payment" : "edc",
            method,
            flow: method === "cash" ? "counter" : "terminal",
            amount,
            status: "succeeded",
            providerReference: reference.trim() || undefined,
            receivedBy: receivedBy.trim() || undefined,
            notes: "Checkout balance settlement",
            idempotencyKey: crypto.randomUUID(),
          }),
        });
        const payBody = (await payRes.json()) as { ok?: boolean; error?: { message?: string } };
        if (!payRes.ok || !payBody.ok) {
          throw new Error(payBody.error?.message || "Unable to record checkout payment.");
        }
      }

      await completeCheckout(activeTarget.id);
      dialogRef.current?.close();
      setNotice(`Checked out ${activeTarget.guestName} (${activeTarget.bookingCode}).`);
      await loadDepartures();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to settle and checkout.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDirectCheckout(row: CheckoutReservation) {
    setSubmitting(true);
    setError(null);
    try {
      await completeCheckout(row.id);
      setNotice(`Checked out ${row.guestName} (${row.bookingCode}).`);
      await loadDepartures();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to complete checkout.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex-1 p-gutter-xl pb-24 flex flex-col gap-gutter-xl">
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


      {notice ? (
        <p role="status" className="rounded-control bg-success-container px-gutter-lg py-gutter-md text-sm text-on-success-container">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-control bg-error-container px-gutter-lg py-gutter-md text-sm text-on-error-container">
          {error}
        </p>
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
              <option value="all">{"All Hotels / Organizations"}</option>
              {hotels.map((hotel) => (
                <option key={hotel.id} value={hotel.id}>
                  {hotel.name}
                </option>
              ))}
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
                            onClick={() => setDetailsTarget(item)}
                            className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 cursor-pointer"
                          >
                            {"View Details"}
                          </button>
                        ) : item.actionMode === "settle_and_checkout" ? (
                          <button
                            type="button"
                            onClick={() => openCheckoutModal(item)}
                            className="h-8 px-gutter-md rounded-control bg-primary text-on-primary hover:bg-primary-hover font-supporting text-supporting-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 cursor-pointer"
                          >
                            {"Settle & Checkout"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openCheckoutModal(item)}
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

      {checkoutTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
        >
          <div className="bg-surface-card border border-border rounded-card shadow-lg w-full max-w-lg overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg border-b border-border flex items-center justify-between">
              <div>
                <h2
                  id="checkout-modal-title"
                  className="font-section text-section-heading text-on-surface"
                >
                  {checkoutTarget.actionMode === "settle_and_checkout"
                    ? "Settle Payment & Complete Checkout"
                    : "Complete Guest Checkout"}
                </h2>
                <p className="font-supporting text-supporting-sm text-on-surface-muted">
                  {`${checkoutTarget.bookingCode} • ${checkoutTarget.guestName} (Room ${checkoutTarget.roomNumber})`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutTarget(null)}
                aria-label="Close checkout dialog"
                className="inline-flex items-center justify-center w-8 h-8 rounded-control text-on-surface-muted hover:bg-surface-muted cursor-pointer"
              >
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>

            <div className="p-gutter-xl flex flex-col gap-gutter-lg max-h-[75vh] overflow-y-auto">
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
                        {`${ch.chargeCategory}: ${ch.description} (${ch.folioStatus})`}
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
              ) : null}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="checkout-inspection-action"
                    className="font-label text-label-md text-on-surface"
                  >
                    Checkout Inspection ({checkoutTarget.inspectionLabel})
                  </label>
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
                    <option value="mark_passed">Mark Checkout Inspection Cleared</option>
                    <option value="schedule_audit">Schedule / Queue Checkout Audit</option>
                    <option value="keep">Keep Current Status</option>
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="checkout-next-room-status"
                    className="font-label text-label-md text-on-surface"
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
                    <option value="cleaning">Cleaning / Inspection Queue</option>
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
                        onClick={() => setCheckoutTarget(null)}
                        className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-supporting-sm cursor-pointer"
                      >
                        No
                      </button>
                    ) : null}
                  </div>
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
                onClick={() => setCheckoutTarget(null)}
                className="h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md cursor-pointer"
              >
                Cancel
              </button>
              {checkoutScheduleValidation.kind === "past" ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setCheckoutTarget(null);
                      router.push("/dashboard/stay-extensions");
                    }}
                    className="h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md cursor-pointer"
                  >
                    Extend Stay
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const id = checkoutTarget.id;
                      setCheckoutTarget(null);
                      router.push(`/dashboard/add-edit-reservation?id=${encodeURIComponent(id)}`);
                    }}
                    className="h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md cursor-pointer"
                  >
                    Update Booking Date
                  </button>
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
          </div>
        </div>
      ) : null}

      {detailsTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-details-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
        >
          <div className="bg-surface-card border border-border rounded-card shadow-lg w-full max-w-lg overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg border-b border-border flex items-center justify-between">
              <div>
                <h2
                  id="checkout-details-title"
                  className="font-section text-section-heading text-on-surface"
                >
                  {`${detailsTarget.bookingCode} • Checkout Summary`}
                </h2>
                <p className="font-supporting text-supporting-sm text-on-surface-muted">
                  {`${detailsTarget.hotelName} • ${detailsTarget.sourceLabel}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailsTarget(null)}
                aria-label="Close checkout details"
                className="inline-flex items-center justify-center w-8 h-8 rounded-control text-on-surface-muted hover:bg-surface-muted cursor-pointer"
              >
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>

            <div className="p-gutter-xl grid grid-cols-1 sm:grid-cols-2 gap-gutter-md text-body-md">
              <div>
                <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                  Guest Name
                </span>
                <span className="font-label text-label-md text-on-surface">
                  {detailsTarget.guestName}
                </span>
              </div>
              <div>
                <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                  Stay Status
                </span>
                <span className="font-label text-label-md text-on-surface">
                  {detailsTarget.stayStatusLabel}
                </span>
              </div>
              <div>
                <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                  Room &amp; Category
                </span>
                <span className="font-body text-body-md text-on-surface">
                  {`${detailsTarget.roomNumber} • ${detailsTarget.categoryName}`}
                </span>
              </div>
              <div>
                <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                  Actual Checkout Date &amp; Time
                </span>
                <span className="font-body text-body-md text-on-surface">
                  {formatDateTimeDisplay(detailsTarget.actualCheckoutAt)}
                </span>
              </div>
              <div>
                <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                  Stay Window
                </span>
                <span className="font-body text-body-md text-on-surface">
                  {`${formatDateShort(detailsTarget.checkInDate)} → ${formatDateShort(detailsTarget.checkOutDate)}`}
                </span>
              </div>
              <div>
                <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                  Final Payment Total
                </span>
                <span className="font-label text-label-md text-on-surface tabular-nums">
                  {`${formatInr(detailsTarget.finalTotalPayable)} (Settled)`}
                </span>
              </div>
              <div>
                <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                  Room Inspection
                </span>
                <span className="font-body text-body-md text-on-surface">
                  {detailsTarget.inspectionLabel}
                </span>
              </div>
              {detailsTarget.inspectionRemarks ? (
                <div>
                  <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                    Remarks
                  </span>
                  <span className="font-body text-body-md text-on-surface">
                    {detailsTarget.inspectionRemarks}
                  </span>
                </div>
              ) : null}
            </div>

            <div className="px-gutter-xl py-gutter-lg border-t border-border bg-surface flex items-center justify-end gap-gutter-md">
              <button
                type="button"
                onClick={() => setDetailsTarget(null)}
                className="h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setDetailsTarget(null);
                  router.push("/dashboard/invoices");
                }}
                className="h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md cursor-pointer"
              >
                View Invoices
              </button>
            </div>
          </div>
        </div>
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

      <dialog
        ref={dialogRef}
        className="m-auto w-full max-w-md rounded-card border border-border bg-surface-card p-gutter-xl shadow-lg backdrop:bg-black/40"
      >
        <form onSubmit={handleSettleAndCheckout} className="flex flex-col gap-gutter-lg">
          <h2 className="font-section text-section-heading text-on-surface">
            Settle Balance & Checkout
          </h2>
          {activeTarget ? (
            <p className="text-sm text-on-surface-muted">
              {activeTarget.guestName} ({activeTarget.bookingCode}) · Balance due:{" "}
              <strong>{INR.format(activeTarget.dueAmount)}</strong>
            </p>
          ) : null}
          <label className="flex flex-col gap-1 text-sm font-medium text-on-surface">
            Collection Amount (₹)
            <input
              type="number"
              min="0"
              step="0.01"
              required
              value={collectAmount}
              onChange={(e) => setCollectAmount(e.target.value)}
              className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-on-surface">
            Payment Method
            <select
              value={method}
              onChange={(e) =>
                setMethod(e.target.value as "upi" | "debit_card" | "credit_card" | "cash")
              }
              className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm"
            >
              <option value="upi">UPI</option>
              <option value="debit_card">Debit Card (EDC)</option>
              <option value="credit_card">Credit Card (EDC)</option>
              <option value="cash">Cash</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-on-surface">
            Reference / UTR / RRN (Optional)
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-on-surface">
            Received By Staff (Optional)
            <input
              type="text"
              value={receivedBy}
              onChange={(e) => setReceivedBy(e.target.value)}
              className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm"
            />
          </label>
          <div className="flex justify-end gap-gutter-md">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="h-10 px-4 rounded-control border border-border bg-surface-card text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 px-4 rounded-control bg-primary text-sm font-medium text-on-primary hover:bg-primary-hover disabled:opacity-50"
            >
              {submitting ? "Processing..." : "Confirm Payment & Checkout"}
            </button>
          </div>
        </form>
      </dialog>
    </main>
  );
}
