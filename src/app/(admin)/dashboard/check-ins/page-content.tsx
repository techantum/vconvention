"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { todayIsoDate } from "@/lib/rooms/rules";

type HotelOption = {
  id: string;
  name: string;
  code: string;
  checkInTime: string;
};

type CategoryOption = {
  id: string;
  hotelId: string;
  name: string;
};

type SourceOption = {
  value: string;
  label: string;
};

type CheckInArrivalDto = {
  id: string;
  recordKind: "walk_in" | "allocation" | "ota";
  bookingCode: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  hotelId: string;
  hotelName: string;
  categoryId: string | null;
  categoryName: string;
  roomId: string | null;
  roomNumber: string | null;
  roomFloor: string | null;
  sourceKey: string;
  sourceLabel: string;
  checkInDate: string;
  checkOutDate: string;
  etaLabel: string;
  roomReadinessKey: "ready" | "assign" | "cleaning" | "maintenance" | "occupied";
  roomReadinessLabel: string;
  roomReadinessTone: "success" | "warning" | "error" | "info";
  checkInStatus: "confirmed" | "checked-in";
  checkInStatusLabel: string;
  actualCheckInAt: string | null;
  totalPayable: number;
  advanceAmount: number;
  balanceDue: number;
  balanceLabel: string;
  paymentMode: string;
  idProofType: string;
  adults: number;
  children: number;
  specialRequests: string | null;
  actionMode: "complete_check_in" | "assign_and_check_in" | "view_details";
};

type AvailableRoomOption = {
  id: string;
  hotelId: string;
  categoryId: string;
  categoryName: string;
  roomNumber: string;
  floor: string;
  status: string;
};

type CheckInsWorkspaceResponse = {
  today: string;
  hotels: HotelOption[];
  categories: CategoryOption[];
  sources: SourceOption[];
  arrivals: CheckInArrivalDto[];
  availableRooms: AvailableRoomOption[];
};

const ARRIVAL_STATUS_OPTIONS = [
  { value: "all", label: "All Statuses" },
  { value: "ready", label: "Ready" },
  { value: "assign", label: "Assign Room" },
  { value: "cleaning", label: "Needs Housekeeping" },
  { value: "checked-in", label: "Checked-In" },
] as const;

const ID_PROOF_OPTIONS = [
  { value: "aadhaar", label: "Aadhaar Card" },
  { value: "passport", label: "Passport" },
  { value: "dl", label: "Driving License" },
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

function readinessBadgeClass(tone: "success" | "warning" | "error" | "info"): string {
  if (tone === "info") {
    return "inline-flex items-center px-2.5 py-1 rounded-full bg-info-container text-on-info-container font-supporting text-supporting-sm";
  }
  if (tone === "error") {
    return "inline-flex items-center px-2.5 py-1 rounded-full bg-error-container text-on-error-container font-supporting text-supporting-sm";
  }
  if (tone === "warning") {
    return "inline-flex items-center px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-supporting text-supporting-sm";
  }
  return "inline-flex items-center px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm";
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

function formatInr(value: number): string {
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

function resolveDefaultHotelId(hotels: HotelOption[]): string {
  const vConvention = hotels.find((h) => {
    const compact = h.name.toLowerCase().replace(/\s+/g, "");
    return compact.includes("vconvention") || h.code.toLowerCase() === "vch-demo";
  });
  return vConvention?.id ?? hotels[0]?.id ?? "";
}

export function CheckInsContent() {
  const router = useRouter();

  const [serverToday, setServerToday] = useState(() => todayIsoDate());
  const [hotels, setHotels] = useState<HotelOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [sources, setSources] = useState<SourceOption[]>([
    { value: "walk-in", label: "Walk-In" },
    { value: "direct", label: "Direct Web" },
    { value: "booking-com", label: "Booking.com" },
    { value: "makemytrip", label: "MakeMyTrip" },
  ]);
  const [arrivals, setArrivals] = useState<CheckInArrivalDto[]>([]);
  const [availableRooms, setAvailableRooms] = useState<AvailableRoomOption[]>([]);

  const [hotelFilter, setHotelFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);

  const [checkInTarget, setCheckInTarget] = useState<CheckInArrivalDto | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState("");
  const [idProofType, setIdProofType] = useState<"aadhaar" | "passport" | "dl">("aadhaar");
  const [idVerified, setIdVerified] = useState(true);
  const [collectBalance, setCollectBalance] = useState(false);
  const [collectedAmount, setCollectedAmount] = useState("");
  const [paymentMode, setPaymentMode] = useState<"upi" | "edc" | "cash">("upi");
  const [remarks, setRemarks] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSubmittingCheckIn, setIsSubmittingCheckIn] = useState(false);

  const [detailsTarget, setDetailsTarget] = useState<CheckInArrivalDto | null>(null);

  const showToast = useCallback((message: string, isError = false) => {
    setToast({ message, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const fetchCheckIns = useCallback(async () => {
    const params = new URLSearchParams();
    if (hotelFilter) params.set("hotelId", hotelFilter);
    if (categoryFilter !== "all") params.set("categoryId", categoryFilter);
    if (sourceFilter !== "all") params.set("source", sourceFilter);
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (searchQuery.trim()) params.set("q", searchQuery.trim());

    const qs = params.toString();
    return apiJson<CheckInsWorkspaceResponse>(`/api/check-ins${qs ? `?${qs}` : ""}`);
  }, [hotelFilter, categoryFilter, sourceFilter, statusFilter, searchQuery]);

  const applyWorkspaceData = useCallback(
    (data: CheckInsWorkspaceResponse) => {
      const nextDefaultId = resolveDefaultHotelId(data.hotels);
      const nextHotelId =
        hotelFilter && data.hotels.some((h) => h.id === hotelFilter)
          ? hotelFilter
          : nextDefaultId;

      if (data.today) {
        setServerToday(data.today);
      }
      setHotels(data.hotels);
      setCategories(data.categories);
      if (data.sources.length > 0) {
        setSources(data.sources);
      }
      setArrivals(
        nextHotelId
          ? data.arrivals.filter((item) => item.hotelId === nextHotelId)
          : data.arrivals,
      );
      setAvailableRooms(data.availableRooms);
      if (nextHotelId && nextHotelId !== hotelFilter) {
        setHotelFilter(nextHotelId);
      }
    },
    [hotelFilter],
  );

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const data = await fetchCheckIns();
      applyWorkspaceData(data);
    } catch (err: unknown) {
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setErrorBanner(err instanceof Error ? err.message : "Failed to load scheduled arrivals.");
    } finally {
      setLoading(false);
    }
  }, [fetchCheckIns, applyWorkspaceData, router]);

  useEffect(() => {
    let cancelled = false;
    void fetchCheckIns()
      .then((data) => {
        if (cancelled) return;
        setErrorBanner(null);
        applyWorkspaceData(data);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiRequestError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setErrorBanner(err instanceof Error ? err.message : "Failed to load scheduled arrivals.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchCheckIns, applyWorkspaceData, router]);

  const defaultHotelId = useMemo(() => resolveDefaultHotelId(hotels), [hotels]);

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
      if (match) return match.name;
    }
    return "VCONVENTION Sample Hotel";
  }, [hotels, hotelFilter, defaultHotelId]);

  const hasActiveFilters = Boolean(
    (defaultHotelId && hotelFilter !== "" && hotelFilter !== defaultHotelId) ||
      categoryFilter !== "all" ||
      sourceFilter !== "all" ||
      statusFilter !== "all" ||
      searchQuery.trim() !== "",
  );

  function handleResetFilters() {
    setHotelFilter(defaultHotelId);
    setCategoryFilter("all");
    setSourceFilter("all");
    setStatusFilter("all");
    setSearchQuery("");
    setPage(1);
  }

  const totalPages = Math.max(1, Math.ceil(arrivals.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginatedArrivals = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return arrivals.slice(start, start + pageSize);
  }, [arrivals, pageSize, safePage]);

  function openCheckInModal(item: CheckInArrivalDto) {
    setCheckInTarget(item);
    setModalError(null);
    const matchingRooms = availableRooms.filter((r) => r.hotelId === item.hotelId);
    const categoryRooms = item.categoryId
      ? matchingRooms.filter((r) => r.categoryId === item.categoryId)
      : matchingRooms;

    if (item.roomId && item.roomReadinessKey === "ready") {
      setSelectedRoomId(item.roomId);
    } else if (categoryRooms.length > 0 && categoryRooms[0]) {
      setSelectedRoomId(categoryRooms[0].id);
    } else if (matchingRooms.length > 0 && matchingRooms[0]) {
      setSelectedRoomId(matchingRooms[0].id);
    } else {
      setSelectedRoomId(item.roomId ?? "");
    }

    const proof =
      item.idProofType === "passport" || item.idProofType === "dl" ? item.idProofType : "aadhaar";
    setIdProofType(proof);
    setIdVerified(true);
    setCollectBalance(item.balanceDue > 0);
    setCollectedAmount(item.balanceDue > 0 ? String(Math.round(item.balanceDue)) : "0");
    setPaymentMode("upi");
    setRemarks("");
  }

  const modalRoomCandidates = useMemo(() => {
    if (!checkInTarget) return [];
    const hotelRooms = availableRooms.filter((r) => r.hotelId === checkInTarget.hotelId);
    const sameCategory = checkInTarget.categoryId
      ? hotelRooms.filter((r) => r.categoryId === checkInTarget.categoryId)
      : hotelRooms;
    const otherCategories = checkInTarget.categoryId
      ? hotelRooms.filter((r) => r.categoryId !== checkInTarget.categoryId)
      : [];
    const list = [...sameCategory, ...otherCategories];
    if (
      checkInTarget.roomId &&
      checkInTarget.roomReadinessKey === "ready" &&
      !list.some((r) => r.id === checkInTarget.roomId)
    ) {
      list.unshift({
        id: checkInTarget.roomId,
        hotelId: checkInTarget.hotelId,
        categoryId: checkInTarget.categoryId ?? "",
        categoryName: checkInTarget.categoryName,
        roomNumber: checkInTarget.roomNumber ?? "",
        floor: checkInTarget.roomFloor ?? "",
        status: "reserved",
      });
    }
    return list;
  }, [availableRooms, checkInTarget]);

  const checkInDateValidation = useMemo(() => {
    if (!checkInTarget) {
      return { allowed: false, kind: "none" as const, message: null as string | null };
    }
    if (serverToday < checkInTarget.checkInDate) {
      return {
        allowed: false,
        kind: "early" as const,
        message: `Check-in cannot be confirmed before the scheduled check-in date (${formatDateShort(checkInTarget.checkInDate)}). Today is ${formatDateShort(serverToday)}.`,
      };
    }
    if (serverToday > checkInTarget.checkInDate) {
      return {
        allowed: false,
        kind: "past" as const,
        message: `Scheduled check-in date (${formatDateShort(checkInTarget.checkInDate)}) has passed. Booking dates are not changed automatically — update the booking date through an authorized reservation edit before checking in.`,
      };
    }
    return { allowed: true, kind: "match" as const, message: null as string | null };
  }, [checkInTarget, serverToday]);

  async function handleConfirmCheckIn() {
    if (!checkInTarget || isSubmittingCheckIn) return;
    setModalError(null);

    if (!checkInDateValidation.allowed) {
      setModalError(
        checkInDateValidation.message ??
          "Check-in confirmation is only allowed on the scheduled check-in date.",
      );
      return;
    }

    if (!idVerified) {
      setModalError("Please verify guest ID proof before completing check-in.");
      return;
    }

    const needsRoomSelection =
      checkInTarget.actionMode === "assign_and_check_in" ||
      checkInTarget.roomReadinessKey !== "ready";
    if (needsRoomSelection && !selectedRoomId) {
      setModalError("Please select an available room to assign before check-in.");
      return;
    }

    const parsedCollected = collectBalance ? Number(collectedAmount || 0) : 0;
    if (collectBalance && (Number.isNaN(parsedCollected) || parsedCollected < 0)) {
      setModalError("Enter a valid payment amount.");
      return;
    }

    setIsSubmittingCheckIn(true);
    try {
      const res = await apiJson<{
        checkedIn: {
          bookingCode: string;
          guestName: string;
          roomNumber: string;
          actualCheckInAt: string;
        };
      }>("/api/check-ins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recordKind: checkInTarget.recordKind,
          recordId: checkInTarget.id,
          roomId: selectedRoomId || checkInTarget.roomId || null,
          idProofType,
          idVerified,
          collectBalance,
          collectedAmount: parsedCollected,
          paymentMode,
          remarks: remarks.trim() || undefined,
        }),
      });

      setCheckInTarget(null);
      showToast(
        `${res.checkedIn.guestName} checked into Room ${res.checkedIn.roomNumber}. Room status updated to Occupied.`,
        false,
      );
      await loadWorkspace();
    } catch (err: unknown) {
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setModalError(err instanceof Error ? err.message : "Failed to complete check-in.");
    } finally {
      setIsSubmittingCheckIn(false);
    }
  }

  return (
    <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h1
            data-design-text-token="page-title"
            className="font-title text-page-title text-on-surface"
          >
            {"Check-Ins"}
          </h1>
          <p
            data-design-text-token="body-md"
            className="font-body text-body-md text-on-surface-muted"
          >
            {`Today's scheduled arrivals at ${subtitleHotelName} with room assignment and ID verification.`}
          </p>
        </div>
        <PermissionGate permission="walk_in_booking.view">
          <button
            type="button"
            onClick={() => router.push("/dashboard/walk-in-booking")}
            className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 cursor-pointer"
          >
            <svg
              className="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M5 12h14" />
              <path d="M12 5v14" />
            </svg>
            <span data-design-text-token="label-md" className="font-label text-label-md">
              {"Walk-In Check-In"}
            </span>
          </button>
        </PermissionGate>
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
        aria-label="Today's Arrivals"
        className="bg-surface-card border border-border rounded-card overflow-hidden"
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
              placeholder="Search booking ID or guest..."
              aria-label="Search arrivals"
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
                <option value="">{"VCONVENTION Sample Hotel"}</option>
              ) : (
                hotels.map((hotel) => (
                  <option key={hotel.id} value={hotel.id}>
                    {hotel.name}
                  </option>
                ))
              )}
            </Select>
            <Select
              aria-label="Filter by Category"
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
                  {cat.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by Source"
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value);
                setPage(1);
              }}
              className="pl-3 pr-9"
              iconClassName="w-4 h-4 right-3"
            >
              <option value="all">{"All Sources"}</option>
              {sources.map((src) => (
                <option key={src.value} value={src.value}>
                  {src.label}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by Arrival Status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="pl-3 pr-9"
              iconClassName="w-4 h-4 right-3"
            >
              {ARRIVAL_STATUS_OPTIONS.map((opt) => (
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
                  {"Guest & Source"}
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
                  {"Room Readiness"}
                </th>
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                >
                  {"Balance Due"}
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
                    colSpan={6}
                    className="py-10 px-gutter-lg text-center font-body text-body-md text-on-surface-muted"
                  >
                    Loading scheduled arrivals...
                  </td>
                </tr>
              ) : paginatedArrivals.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 px-gutter-lg text-center font-body text-body-md text-on-surface-muted"
                  >
                    No arrivals found matching your filters.
                  </td>
                </tr>
              ) : (
                paginatedArrivals.map((item) => {
                  const roomText = item.roomNumber
                    ? `${item.categoryName} • Room ${item.roomNumber}`
                    : `${item.categoryName} • Unassigned`;

                  return (
                    <tr key={`${item.recordKind}:${item.id}`} className="hover:bg-surface">
                      <td className="py-gutter-md px-gutter-lg font-label text-label-md text-primary tabular-nums whitespace-nowrap">
                        <div>{item.bookingCode}</div>
                        <div className="font-supporting text-supporting-sm text-on-surface-muted">
                          {item.checkInStatusLabel}
                        </div>
                      </td>
                      <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                        <p className="font-label text-label-md text-on-surface">{item.guestName}</p>
                        <p className="font-supporting text-supporting-sm text-on-surface-muted">
                          {`${item.sourceLabel} • ${item.etaLabel}`}
                        </p>
                      </td>
                      <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                        {roomText}
                      </td>
                      <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                        <span className={readinessBadgeClass(item.roomReadinessTone)}>
                          {item.roomReadinessLabel}
                        </span>
                      </td>
                      <td className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
                        {item.balanceLabel}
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
                          ) : item.actionMode === "assign_and_check_in" ? (
                            <button
                              type="button"
                              onClick={() => openCheckInModal(item)}
                              className="h-8 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-supporting text-supporting-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 cursor-pointer"
                            >
                              {"Assign & Check-In"}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openCheckInModal(item)}
                              className="h-8 px-gutter-md rounded-control bg-primary text-on-primary hover:bg-primary-hover font-supporting text-supporting-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 cursor-pointer"
                            >
                              {"Complete Check-In"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={safePage}
          pageSize={pageSize}
          totalItems={arrivals.length}
          onPageChange={setPage}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          }}
          itemLabel="arrivals"
        />
      </section>

      {checkInTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkin-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
        >
          <div className="bg-surface-card border border-border rounded-card shadow-lg w-full max-w-lg overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg border-b border-border flex items-center justify-between">
              <div>
                <h2
                  id="checkin-modal-title"
                  className="font-section text-section-heading text-on-surface"
                >
                  {checkInTarget.actionMode === "assign_and_check_in"
                    ? "Assign Room & Complete Check-In"
                    : "Complete Guest Check-In"}
                </h2>
                <p className="font-supporting text-supporting-sm text-on-surface-muted">
                  {`${checkInTarget.bookingCode} • ${checkInTarget.guestName} (${checkInTarget.sourceLabel})`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckInTarget(null)}
                aria-label="Close check-in dialog"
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

            <div className="p-gutter-xl flex flex-col gap-gutter-lg">
              <div className="p-gutter-md rounded-control bg-surface border border-border grid grid-cols-2 gap-gutter-md text-body-md">
                <div>
                  <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                    Stay Dates
                  </span>
                  <span className="font-label text-label-md text-on-surface">
                    {`${formatDateShort(checkInTarget.checkInDate)} → ${formatDateShort(checkInTarget.checkOutDate)}`}
                  </span>
                </div>
                <div>
                  <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                    Balance Due
                  </span>
                  <span className="font-label text-label-md text-on-surface tabular-nums">
                    {checkInTarget.balanceLabel}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="checkin-room-select"
                  className="font-label text-label-md text-on-surface"
                >
                  {checkInTarget.actionMode === "assign_and_check_in" ||
                  checkInTarget.roomReadinessKey !== "ready"
                    ? "Assign Ready Room"
                    : "Assigned Room"}
                </label>
                <Select
                  id="checkin-room-select"
                  aria-label="Select room for check-in"
                  value={selectedRoomId}
                  onChange={(e) => setSelectedRoomId(e.target.value)}
                  wrapperClassName="relative w-full"
                  className="w-full pl-3 pr-9"
                  iconClassName="w-4 h-4 right-3"
                >
                  <option value="">{"Select an available room..."}</option>
                  {modalRoomCandidates.map((room) => (
                    <option key={room.id} value={room.id}>
                      {`Room ${room.roomNumber} (${room.categoryName}${room.floor ? ` • Floor ${room.floor}` : ""})`}
                    </option>
                  ))}
                </Select>
                {modalRoomCandidates.length === 0 ? (
                  <p className="font-supporting text-supporting-sm text-on-error-container">
                    No ready/unoccupied rooms are currently available in this hotel.
                  </p>
                ) : null}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="checkin-id-type"
                    className="font-label text-label-md text-on-surface"
                  >
                    ID Proof Verified
                  </label>
                  <Select
                    id="checkin-id-type"
                    aria-label="ID Proof Type"
                    value={idProofType}
                    onChange={(e) =>
                      setIdProofType(e.target.value as "aadhaar" | "passport" | "dl")
                    }
                    wrapperClassName="relative w-full"
                    className="w-full pl-3 pr-9"
                    iconClassName="w-4 h-4 right-3"
                  >
                    {ID_PROOF_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 cursor-pointer font-body text-body-md text-on-surface">
                    <input
                      type="checkbox"
                      checked={idVerified}
                      onChange={(e) => setIdVerified(e.target.checked)}
                      className="w-4 h-4 rounded border-border accent-primary"
                    />
                    <span>Original ID verified at desk</span>
                  </label>
                </div>
              </div>

              {checkInTarget.balanceDue > 0 && checkInTarget.recordKind === "walk_in" ? (
                <div className="p-gutter-md rounded-control bg-surface border border-border flex flex-col gap-gutter-md">
                  <label className="inline-flex items-center gap-2 cursor-pointer font-label text-label-md text-on-surface">
                    <input
                      type="checkbox"
                      checked={collectBalance}
                      onChange={(e) => setCollectBalance(e.target.checked)}
                      className="w-4 h-4 rounded border-border accent-primary"
                    />
                    <span>{`Collect balance payment now (${checkInTarget.balanceLabel})`}</span>
                  </label>
                  {collectBalance ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor="checkin-pay-mode"
                          className="font-supporting text-supporting-sm text-on-surface-muted"
                        >
                          Payment Mode
                        </label>
                        <Select
                          id="checkin-pay-mode"
                          aria-label="Payment Mode"
                          value={paymentMode}
                          onChange={(e) =>
                            setPaymentMode(e.target.value as "upi" | "edc" | "cash")
                          }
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
                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor="checkin-pay-amount"
                          className="font-supporting text-supporting-sm text-on-surface-muted"
                        >
                          Amount Collected (₹)
                        </label>
                        <input
                          id="checkin-pay-amount"
                          type="number"
                          min={0}
                          max={checkInTarget.balanceDue}
                          value={collectedAmount}
                          onChange={(e) => setCollectedAmount(e.target.value)}
                          className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="checkin-remarks"
                  className="font-label text-label-md text-on-surface"
                >
                  Check-In Remarks (Optional)
                </label>
                <input
                  id="checkin-remarks"
                  type="text"
                  maxLength={300}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Key cards issued, early arrival note..."
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              {checkInDateValidation.message ? (
                <div
                  role="alert"
                  className="px-gutter-md py-2.5 rounded-control border border-error/30 bg-error-container text-on-error-container font-supporting text-supporting-sm"
                >
                  {checkInDateValidation.message}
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
                disabled={isSubmittingCheckIn}
                onClick={() => setCheckInTarget(null)}
                className="h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md cursor-pointer"
              >
                Cancel
              </button>
              {checkInDateValidation.kind === "past" &&
              (checkInTarget.recordKind === "walk_in" ||
                checkInTarget.recordKind === "allocation") ? (
                <PermissionGate
                  permission={["all_reservations.update", "reservations_check_in.update"]}
                  hotelId={checkInTarget.hotelId}
                >
                  <button
                    type="button"
                    onClick={() => {
                      const id = checkInTarget.id;
                      setCheckInTarget(null);
                      router.push(`/dashboard/edit-reservation?id=${encodeURIComponent(id)}`);
                    }}
                    className="h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md cursor-pointer"
                  >
                    Update Booking Date
                  </button>
                </PermissionGate>
              ) : null}
              <button
                type="button"
                disabled={isSubmittingCheckIn || !checkInDateValidation.allowed}
                onClick={() => void handleConfirmCheckIn()}
                className="h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                {isSubmittingCheckIn ? "Checking In..." : "Confirm Check-In"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {detailsTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkin-details-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
        >
          <div className="bg-surface-card border border-border rounded-card shadow-lg w-full max-w-lg overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg border-b border-border flex items-center justify-between">
              <div>
                <h2
                  id="checkin-details-title"
                  className="font-section text-section-heading text-on-surface"
                >
                  {`${detailsTarget.bookingCode} • Check-In Details`}
                </h2>
                <p className="font-supporting text-supporting-sm text-on-surface-muted">
                  {`${detailsTarget.hotelName} • ${detailsTarget.sourceLabel}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailsTarget(null)}
                aria-label="Close check-in details"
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
                  Check-In Status
                </span>
                <span className="font-label text-label-md text-on-surface">
                  {detailsTarget.checkInStatusLabel}
                </span>
              </div>
              <div>
                <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                  Room Assigned
                </span>
                <span className="font-body text-body-md text-on-surface">
                  {detailsTarget.roomNumber
                    ? `${detailsTarget.categoryName} • Room ${detailsTarget.roomNumber}`
                    : `${detailsTarget.categoryName} • Unassigned`}
                </span>
              </div>
              <div>
                <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                  Actual Check-In Date & Time
                </span>
                <span className="font-body text-body-md text-on-surface">
                  {formatDateTimeDisplay(detailsTarget.actualCheckInAt)}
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
                  Payment & Balance
                </span>
                <span className="font-label text-label-md text-on-surface tabular-nums">
                  {detailsTarget.totalPayable > 0
                    ? `Paid ${formatInr(detailsTarget.advanceAmount)} / ${formatInr(detailsTarget.totalPayable)} (${detailsTarget.balanceLabel})`
                    : detailsTarget.balanceLabel}
                </span>
              </div>
              {detailsTarget.guestPhone || detailsTarget.guestEmail ? (
                <div className="sm:col-span-2">
                  <span className="font-supporting text-supporting-sm text-on-surface-muted block">
                    Contact
                  </span>
                  <span className="font-body text-body-md text-on-surface">
                    {[detailsTarget.guestPhone, detailsTarget.guestEmail].filter(Boolean).join(" • ")}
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
              <PermissionGate
                permission={["all_reservations.update", "reservations_check_in.update"]}
                hotelId={detailsTarget.hotelId}
              >
                <button
                  type="button"
                  onClick={() => {
                    const id = detailsTarget.id;
                    setDetailsTarget(null);
                    router.push(`/dashboard/edit-reservation?id=${encodeURIComponent(id)}`);
                  }}
                  className="h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md cursor-pointer"
                >
                  Open Reservation
                </button>
              </PermissionGate>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div
          id="check-ins-toast"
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
    </main>
  );
}
