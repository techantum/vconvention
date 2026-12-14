"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";
import { setRouteState } from "@/lib/navigation/clean-route-state";

export type SmartSelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

type SmartSelectProps = {
  id?: string;
  ariaLabel?: string;
  value: string;
  options: readonly SmartSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  hasError?: boolean;
  onChange: (value: string) => void;
  onBlur?: () => void;
  wrapperClassName?: string;
  buttonClassName?: string;
};

export function SmartSelect({
  id,
  ariaLabel,
  value,
  options,
  placeholder = "Select option",
  disabled = false,
  hasError = false,
  onChange,
  onBlur,
  wrapperClassName = "relative w-full",
  buttonClassName,
}: SmartSelectProps) {
  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listboxId = useId();

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  );

  const updatePlacement = useCallback(() => {
    const el = buttonRef.current;
    if (!el || typeof window === "undefined") return;
    const rect = el.getBoundingClientRect();
    const estimatedHeight = Math.min(options.length * 38 + 12, 240);
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    setOpenUpward(spaceBelow < estimatedHeight && spaceAbove > spaceBelow);
  }, [options.length]);

  useEffect(() => {
    if (!open) return;

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setOpen(false);
        onBlur?.();
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };

    const handleReposition = () => updatePlacement();

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    window.addEventListener("scroll", handleReposition, true);
    window.addEventListener("resize", handleReposition);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
      window.removeEventListener("scroll", handleReposition, true);
      window.removeEventListener("resize", handleReposition);
    };
  }, [onBlur, open, updatePlacement]);

  function handleToggle() {
    if (disabled) return;
    if (!open) {
      updatePlacement();
      setOpen(true);
    } else {
      setOpen(false);
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (
      event.key === "ArrowDown" ||
      event.key === "ArrowUp" ||
      event.key === "Enter" ||
      event.key === " "
    ) {
      event.preventDefault();
      if (!open) {
        updatePlacement();
        setOpen(true);
        return;
      }
      if (options.length === 0) return;
      const enabledOptions = options.filter((o) => !o.disabled);
      if (enabledOptions.length === 0) return;
      const currentIdx = enabledOptions.findIndex((o) => o.value === value);
      if (event.key === "ArrowDown") {
        const next = enabledOptions[(currentIdx + 1) % enabledOptions.length];
        if (next) onChange(next.value);
      } else if (event.key === "ArrowUp") {
        const prev =
          enabledOptions[(currentIdx - 1 + enabledOptions.length) % enabledOptions.length];
        if (prev) onChange(prev.value);
      } else {
        setOpen(false);
      }
    } else if (event.key === "Tab" && open) {
      setOpen(false);
      onBlur?.();
    }
  }

  const borderClasses = hasError
    ? "border-error focus:border-error focus:ring-2 focus:ring-error/20"
    : "border-border focus:border-primary focus:ring-2 focus:ring-primary/20";

  const triggerClasses =
    buttonClassName ??
    `w-full h-10 pl-gutter-md pr-9 rounded-control bg-surface-card text-on-surface border font-body text-body-md text-left flex items-center justify-between focus:outline-none ${
      disabled ? "opacity-60 cursor-not-allowed bg-surface-muted" : "cursor-pointer"
    } ${borderClasses}`;

  return (
    <div ref={containerRef} className={wrapperClassName}>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        data-invalid={hasError || undefined}
        disabled={disabled}
        onClick={handleToggle}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          if (!open) onBlur?.();
        }}
        className={triggerClasses}
      >
        <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
        <svg
          className={`w-4 h-4 text-on-surface-muted pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 transition-transform duration-state-change ${
            open ? "rotate-180" : ""
          }`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open ? (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute left-0 right-0 min-w-full z-40 max-h-60 overflow-y-auto rounded-control border border-border bg-surface-card py-1 shadow-lg ${
            openUpward ? "bottom-full mb-1" : "top-full mt-1"
          }`}
        >
          {options.length === 0 ? (
            <li className="px-gutter-md py-2 font-supporting text-supporting-sm text-on-surface-muted">
              No options available
            </li>
          ) : (
            options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <li
                  key={opt.value}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={opt.disabled || undefined}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    if (opt.disabled) return;
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`px-gutter-md py-2 font-body text-body-md flex items-center justify-between gap-2 ${
                    opt.disabled
                      ? "text-on-surface-muted opacity-50 cursor-not-allowed"
                      : isSelected
                        ? "bg-primary-container text-primary font-medium cursor-pointer"
                        : "text-on-surface hover:bg-surface-muted cursor-pointer"
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected ? (
                    <svg
                      className="w-4 h-4 shrink-0 text-primary"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  ) : null}
                </li>
              );
            })
          )}
        </ul>
      ) : null}
    </div>
  );
}

type HotelOptionDto = {
  id: string;
  name: string;
  code: string;
};

type ReservationDto = {
  id: string;
  walkInId: string | null;
  allocationId: string | null;
  bookingCode: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  hotelId: string;
  hotelName: string;
  roomId: string;
  roomNumber: string;
  categoryId: string;
  categoryName: string;
  sourceKey: string;
  sourceLabel: string;
  checkInDate: string;
  checkOutDate: string;
  totalPayable: number;
  advanceAmount: number;
  dueAmount: number;
  paymentMode: string;
  paymentLabel: string;
  paymentTone: "success" | "warning" | "muted";
  status: "confirmed" | "checked_in" | "checked_out" | "cancelled";
  statusFilterKey: string;
  statusEditKey: string;
  statusLabel: string;
  statusTone: "success" | "info" | "warning" | "muted" | "error";
  isPendingPayment: boolean;
  createdAt: string;
};

type ReservationsWorkspaceResponse = {
  hotels: HotelOptionDto[];
  selectedHotelId: string;
  sources?: SmartSelectOption[];
  summary: {
    totalReservations: number;
    recent7DaysCount: number;
    confirmedCount: number;
    checkedInCount: number;
    pendingPaymentCount: number;
    pendingPaymentAmount: number;
  };
  reservations: ReservationDto[];
};

const FLASH_TOAST_KEY = "vconvention.reservations.flashToast";

const STATUS_OPTIONS: readonly SmartSelectOption[] = [
  { value: "all", label: "All Statuses" },
  { value: "confirmed", label: "Confirmed" },
  { value: "checked-in", label: "Checked In" },
  { value: "pending-payment", label: "Pending Payment" },
  { value: "checked-out", label: "Checked Out" },
  { value: "cancelled", label: "Cancelled" },
];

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

function formatInr(amount: number): string {
  return Math.round(amount).toLocaleString("en-IN");
}

function formatDisplayDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || "—";
  const dt = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function paymentBadgeClass(tone: ReservationDto["paymentTone"]): string {
  if (tone === "warning") {
    return "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-supporting text-supporting-sm";
  }
  if (tone === "muted") {
    return "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-muted text-on-surface-muted font-supporting text-supporting-sm";
  }
  return "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm";
}

function statusBadgeClass(tone: ReservationDto["statusTone"]): string {
  switch (tone) {
    case "info":
      return "inline-flex items-center px-2.5 py-1 rounded-full bg-info-container text-on-info-container font-supporting text-supporting-sm";
    case "warning":
      return "inline-flex items-center px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-supporting text-supporting-sm";
    case "error":
      return "inline-flex items-center px-2.5 py-1 rounded-full bg-error-container text-on-error-container font-supporting text-supporting-sm";
    case "muted":
      return "inline-flex items-center px-2.5 py-1 rounded-full bg-surface-muted text-on-surface-muted font-supporting text-supporting-sm";
    case "success":
    default:
      return "inline-flex items-center px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm";
  }
}

export function AllReservationsContent() {
  const router = useRouter();

  const [hotels, setHotels] = useState<HotelOptionDto[]>([]);
  const [sources, setSources] = useState<SmartSelectOption[]>([]);
  const [selectedHotelId, setSelectedHotelId] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [summary, setSummary] = useState({
    totalReservations: 0,
    recent7DaysCount: 0,
    confirmedCount: 0,
    checkedInCount: 0,
    pendingPaymentCount: 0,
    pendingPaymentAmount: 0,
  });
  const [reservations, setReservations] = useState<ReservationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [cancelTarget, setCancelTarget] = useState<ReservationDto | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);

  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);

  const showToast = useCallback((message: string, isError = false) => {
    setToast({ message, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadReservations = useCallback(
    async (hotelIdParam: string) => {
      setLoading(true);
      setErrorBanner(null);
      try {
        const params = new URLSearchParams();
        if (hotelIdParam && hotelIdParam !== "all") {
          params.set("hotelId", hotelIdParam);
        }
        const qs = params.toString();
        let data = await apiJson<ReservationsWorkspaceResponse>(
          `/api/reservations${qs ? `?${qs}` : ""}`,
        );
        const availableHotels = data.hotels ?? [];
        if (hotelIdParam === "all" && availableHotels.length > 0) {
          const defaultId = pickDefaultVConventionHotelId(availableHotels);
          if (defaultId) {
            const defaultParams = new URLSearchParams({ hotelId: defaultId });
            data = await apiJson<ReservationsWorkspaceResponse>(
              `/api/reservations?${defaultParams.toString()}`,
            );
            setSelectedHotelId(defaultId);
          }
        }
        const fetchedHotels = data.hotels ?? [];
        setHotels(fetchedHotels);
        const nextSources = data.sources ?? [];
        setSources(nextSources);
        setSourceFilter((prev) =>
          prev === "all" || nextSources.some((opt) => opt.value === prev) ? prev : "all",
        );
        setSummary(data.summary);
        setReservations(data.reservations ?? []);
      } catch (err: unknown) {
        if (err instanceof ApiRequestError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setErrorBanner(err instanceof Error ? err.message : "Failed to load reservations.");
      } finally {
        setLoading(false);
      }
    },
    [router],
  );

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const flash = window.sessionStorage.getItem(FLASH_TOAST_KEY);
        if (flash) {
          window.sessionStorage.removeItem(FLASH_TOAST_KEY);
          showToast(flash, false);
        }
      } catch {
        // Ignore storage errors
      }
      return loadReservations("all");
    });

    return () => {
      active = false;
    };
  }, [loadReservations, showToast]);

  const hotelOptions = useMemo<SmartSelectOption[]>(() => {
    if (hotels.length === 0) {
      return [{ value: "all", label: "VConvention" }];
    }
    return hotels.map((h) => ({ value: h.id, label: displayHotelName(h.name) }));
  }, [hotels]);

  const sourceOptions = useMemo<SmartSelectOption[]>(() => {
    if (sources.length > 0) {
      return [{ value: "all", label: "All Sources" }, ...sources];
    }
    const seen = new Map<string, string>();
    for (const item of reservations) {
      if (item.sourceKey && !seen.has(item.sourceKey)) {
        seen.set(item.sourceKey, item.sourceLabel);
      }
    }
    return [
      { value: "all", label: "All Sources" },
      ...Array.from(seen.entries())
        .sort(([aKey, aLabel], [bKey, bLabel]) => {
          if (aKey === "walk-in") return -1;
          if (bKey === "walk-in") return 1;
          return aLabel.localeCompare(bLabel);
        })
        .map(([value, label]) => ({ value, label })),
    ];
  }, [reservations, sources]);

  const filteredReservations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reservations.filter((item) => {
      if (sourceFilter !== "all" && item.sourceKey !== sourceFilter) {
        return false;
      }
      if (statusFilter !== "all") {
        if (statusFilter === "pending-payment") {
          if (!item.isPendingPayment) return false;
        } else if (statusFilter === "confirmed") {
          if (item.status !== "confirmed") return false;
        } else if (item.statusFilterKey !== statusFilter) {
          return false;
        }
      }
      if (q) {
        const haystack =
          `${item.bookingCode} ${item.guestName} ${item.guestPhone} ${item.hotelName} ${item.roomNumber} ${item.categoryName} ${item.sourceLabel}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [reservations, searchQuery, sourceFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredReservations.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginatedReservations = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredReservations.slice(start, start + pageSize);
  }, [filteredReservations, pageSize, safePage]);

  function handleHotelFilterChange(nextHotelId: string) {
    setSelectedHotelId(nextHotelId);
    setPage(1);
    void loadReservations(nextHotelId);
  }

  function handleExportCsv() {
    if (filteredReservations.length === 0) {
      showToast("No reservations available to export.", true);
      return;
    }

    const headers = [
      "Booking ID",
      "Guest Name",
      "Guest Phone",
      "Hotel",
      "Room / Category",
      "Source",
      "Check-In",
      "Check-Out",
      "Amount (INR)",
      "Payment",
      "Status",
    ];

    const rows = filteredReservations.map((item) => [
      item.bookingCode,
      item.guestName,
      item.guestPhone || "",
      item.hotelName,
      `${item.roomNumber} • ${item.categoryName}`,
      item.sourceLabel,
      item.checkInDate,
      item.checkOutDate,
      item.totalPayable.toFixed(2),
      item.paymentLabel,
      item.statusLabel,
    ]);

    const csvLines = [
      headers.map(escapeCsvCell).join(","),
      ...rows.map((r) => r.map(escapeCsvCell).join(",")),
    ];
    const blob = new Blob([csvLines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const today = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `reservations-${today}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  async function handleConfirmCancel() {
    if (!cancelTarget || isCancelling) return;
    setIsCancelling(true);
    try {
      const res = await apiJson<{ reservation: ReservationDto }>(
        `/api/reservations/${encodeURIComponent(cancelTarget.id)}`,
        { method: "PATCH" },
      );
      setCancelTarget(null);
      showToast(`Reservation ${res.reservation.bookingCode} cancelled.`, false);
      await loadReservations(selectedHotelId);
    } catch (err: unknown) {
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/login");
        return;
      }
      showToast(err instanceof Error ? err.message : "Failed to cancel reservation.", true);
    } finally {
      setIsCancelling(false);
    }
  }

  return (
    <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl">
      <div className="sticky top-16 z-10 -mx-gutter-xl -mt-gutter-xl border-b border-border bg-surface/95 px-gutter-xl py-gutter-md backdrop-blur-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h1
            data-design-text-token="page-title"
            className="font-title text-page-title text-on-surface"
          >
            {"All Reservations"}
          </h1>
          <p
            data-design-text-token="body-md"
            className="font-body text-body-md text-on-surface-muted"
          >
            {"View, filter, and manage hotel bookings across all properties and OTA channels."}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end self-end lg:self-auto shrink-0 gap-gutter-md">
          <Button
            variant="secondary"
            data-component-id="button-secondary"
            data-component-type="button"
            data-component-variant="secondary"
            onClick={handleExportCsv}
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
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" x2="12" y1="3" y2="15" />
            </svg>
            <span data-design-text-token="label-md" className="font-label text-label-md">
              {"Export CSV"}
            </span>
          </Button>
          <PermissionGate permission="walk_in_booking.view">
            <Button
              variant="primary"
              href="/dashboard/walk-in-booking"
              data-component-id="button-with-icon"
              data-component-type="button"
              data-component-variant="with-icon"
            >
              <svg
                className="w-4 h-4 group-hover:rotate-90"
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
                {"New Walk-In"}
              </span>
            </Button>
          </PermissionGate>
        </div>
      </div>

      {errorBanner ? (
        <div
          role="alert"
          className="px-gutter-lg py-gutter-md rounded-control border border-error/30 bg-error-container text-on-error-container font-body text-body-md flex items-center justify-between gap-gutter-md"
        >
          <span>{errorBanner}</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void loadReservations(selectedHotelId)}
          >
            Retry
          </Button>
        </div>
      ) : null}

      <section
        aria-label="Reservation Summary"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-lg items-stretch"
      >
        <article
          data-component-id="card-outlined"
          data-component-type="card"
          data-component-variant="outlined"
          className="h-full bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col justify-between gap-gutter-md"
        >
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2
              data-design-text-token="label-md"
              className="font-label text-label-md text-on-surface-muted"
            >
              {"Total Reservations"}
            </h2>
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-control bg-primary-container text-primary">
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
                <path d="M8 2v4" />
                <path d="M16 2v4" />
                <rect width="18" height="18" x="3" y="4" rx="2" />
                <path d="M3 10h18" />
              </svg>
            </span>
          </header>
          <div className="flex flex-col gap-gutter-xs">
            <p
              data-design-text-token="kpi-value"
              className="font-kpi text-kpi-value text-on-surface tabular-nums"
            >
              {summary.totalReservations}
            </p>
            <p
              data-design-text-token="supporting-sm"
              className="font-supporting text-supporting-sm text-on-success-container"
            >
              {`+${summary.recent7DaysCount} in last 7 days`}
            </p>
          </div>
        </article>
        <article
          data-component-id="card-outlined"
          data-component-type="card"
          data-component-variant="outlined"
          className="h-full bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col justify-between gap-gutter-md"
        >
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2
              data-design-text-token="label-md"
              className="font-label text-label-md text-on-surface-muted"
            >
              {"Confirmed"}
            </h2>
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-control bg-success-container text-on-success-container">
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
                <circle cx="12" cy="12" r="10" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </span>
          </header>
          <div className="flex flex-col gap-gutter-xs">
            <p
              data-design-text-token="kpi-value"
              className="font-kpi text-kpi-value text-on-surface tabular-nums"
            >
              {summary.confirmedCount}
            </p>
            <p
              data-design-text-token="supporting-sm"
              className="font-supporting text-supporting-sm text-on-surface-muted"
            >
              {"Upcoming arrivals"}
            </p>
          </div>
        </article>
        <article
          data-component-id="card-outlined"
          data-component-type="card"
          data-component-variant="outlined"
          className="h-full bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col justify-between gap-gutter-md"
        >
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2
              data-design-text-token="label-md"
              className="font-label text-label-md text-on-surface-muted"
            >
              {"Checked In"}
            </h2>
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-control bg-info-container text-on-info-container">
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
                <path d="M2 18v3c0 .6.4 1 1 1h4v-3h3v-3h2l1.4-1.4a6.5 6.5 0 1 0-4-4Z" />
                <circle cx="16.5" cy="7.5" r=".5" fill="currentColor" />
              </svg>
            </span>
          </header>
          <div className="flex flex-col gap-gutter-xs">
            <p
              data-design-text-token="kpi-value"
              className="font-kpi text-kpi-value text-on-surface tabular-nums"
            >
              {summary.checkedInCount}
            </p>
            <p
              data-design-text-token="supporting-sm"
              className="font-supporting text-supporting-sm text-on-surface-muted"
            >
              {"Currently in-house"}
            </p>
          </div>
        </article>
        <article
          data-component-id="card-outlined"
          data-component-type="card"
          data-component-variant="outlined"
          className="h-full bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col justify-between gap-gutter-md"
        >
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2
              data-design-text-token="label-md"
              className="font-label text-label-md text-on-surface-muted"
            >
              {"Pending Payment"}
            </h2>
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-control bg-warning-container text-on-warning-container">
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
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </span>
          </header>
          <div className="flex flex-col gap-gutter-xs">
            <p
              data-design-text-token="kpi-value"
              className="font-kpi text-kpi-value text-on-surface tabular-nums"
            >
              {summary.pendingPaymentCount}
            </p>
            <p
              data-design-text-token="supporting-sm"
              className="font-supporting text-supporting-sm text-on-warning-container"
            >
              {`₹${formatInr(summary.pendingPaymentAmount)} due at desk`}
            </p>
          </div>
        </article>
      </section>

      <section aria-label="Reservations List">
        <div
          data-component-id="table-standard"
          data-component-type="table"
          data-component-variant="standard"
          className="bg-surface-card border border-border rounded-card overflow-visible"
        >
          <div className="p-gutter-xl border-b border-border flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="relative flex-1 min-w-[240px]">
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
                placeholder="Search booking ID, guest, or phone..."
                aria-label="Search reservations"
                className="h-10 pl-9 pr-gutter-md w-full rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-colors duration-state-change"
              />
            </div>
            <div className="flex flex-wrap items-center justify-end self-end lg:self-auto shrink-0 gap-gutter-md">
              <div
                data-component-id="select-native"
                data-component-type="select"
                data-component-variant="native"
                className="relative inline-flex items-center"
              >
                <SmartSelect
                  id="filter-hotel"
                  ariaLabel="Filter by Hotel"
                  value={selectedHotelId}
                  options={hotelOptions}
                  onChange={handleHotelFilterChange}
                  wrapperClassName="relative min-w-[180px]"
                />
              </div>
              <div
                data-component-id="select-native"
                data-component-type="select"
                data-component-variant="native"
                className="relative inline-flex items-center"
              >
                <SmartSelect
                  id="filter-source"
                  ariaLabel="Filter by Booking Source"
                  value={sourceFilter}
                  options={sourceOptions}
                  onChange={(next) => {
                    setSourceFilter(next);
                    setPage(1);
                  }}
                  wrapperClassName="relative min-w-[155px]"
                />
              </div>
              <div
                data-component-id="select-native"
                data-component-type="select"
                data-component-variant="native"
                className="relative inline-flex items-center"
              >
                <SmartSelect
                  id="filter-status"
                  ariaLabel="Filter by Booking Status"
                  value={statusFilter}
                  options={STATUS_OPTIONS}
                  onChange={(next) => {
                    setStatusFilter(next);
                    setPage(1);
                  }}
                  wrapperClassName="relative min-w-[165px]"
                />
              </div>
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
                    <span data-design-text-token="label-md">{"Booking ID"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Guest Name"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Hotel"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Room / Category"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Source"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Check-In"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Check-Out"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Amount"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Payment"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap"
                  >
                    <span data-design-text-token="label-md">{"Status"}</span>
                  </th>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap text-center"
                  >
                    <span data-design-text-token="label-md">{"Action"}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loading ? (
                  <tr>
                    <td
                      colSpan={11}
                      className="py-10 px-gutter-lg text-center font-body text-body-md text-on-surface-muted"
                    >
                      Loading reservations...
                    </td>
                  </tr>
                ) : paginatedReservations.length === 0 ? (
                  <tr>
                    <td
                      colSpan={11}
                      className="py-10 px-gutter-lg text-center font-body text-body-md text-on-surface-muted"
                    >
                      No reservations found matching your filters.
                    </td>
                  </tr>
                ) : (
                  paginatedReservations.map((item) => {
                    const cancelDisabled =
                      item.status === "cancelled" ||
                      item.status === "checked_in" ||
                      item.status === "checked_out";
                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-surface transition-colors duration-state-change"
                      >
                        <td className="py-gutter-md px-gutter-lg font-label text-label-md text-primary tabular-nums whitespace-nowrap">
                          <span data-design-text-token="label-md">{item.bookingCode}</span>
                        </td>
                        <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                          <span data-design-text-token="body-md">{item.guestName}</span>
                        </td>
                        <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                          <span data-design-text-token="body-md">{item.hotelName}</span>
                        </td>
                        <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface whitespace-nowrap">
                          <span data-design-text-token="body-md">
                            {`${item.roomNumber} • ${item.categoryName}`}
                          </span>
                        </td>
                        <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted whitespace-nowrap">
                          <span data-design-text-token="body-md">{item.sourceLabel}</span>
                        </td>
                        <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                          <span data-design-text-token="body-md">
                            {formatDisplayDate(item.checkInDate)}
                          </span>
                        </td>
                        <td className="py-gutter-md px-gutter-lg font-body text-body-md text-on-surface-muted tabular-nums whitespace-nowrap">
                          <span data-design-text-token="body-md">
                            {formatDisplayDate(item.checkOutDate)}
                          </span>
                        </td>
                        <td className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
                          <span data-design-text-token="label-md">
                            {`₹${formatInr(item.totalPayable)}`}
                          </span>
                        </td>
                        <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                          <span className={paymentBadgeClass(item.paymentTone)}>
                            <span data-design-text-token="supporting-sm">
                              {item.paymentLabel}
                            </span>
                          </span>
                        </td>
                        <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                          <span className={statusBadgeClass(item.statusTone)}>
                            <span data-design-text-token="supporting-sm">{item.statusLabel}</span>
                          </span>
                        </td>
                        <td className="py-gutter-md px-gutter-lg text-center whitespace-nowrap">
                          <div className="inline-flex items-center justify-center gap-gutter-sm">
                            <Button
                              variant="secondary"
                              size="sm"
                              href={`/dashboard/reservation-payments?id=${encodeURIComponent(item.id)}`}
                            >
                              {"Payments"}
                            </Button>
                            <PermissionGate
                              permission="all_reservations.update"
                              hotelId={item.hotelId}
                            >
                              <Button
                                variant="secondary"
                                size="sm"
                                href={`/dashboard/edit-reservation?id=${encodeURIComponent(item.id)}`}
                                onClick={() => {
                                  const selectedHotelName =
                                    item.hotelName ||
                                    hotels.find((h) => h.id === selectedHotelId)?.name;
                                  setRouteState("edit-reservation-hotel", {
                                    reservationId: item.id,
                                    hotelName: selectedHotelName
                                      ? displayHotelName(selectedHotelName)
                                      : "",
                                  });
                                }}
                              >
                                {"Edit"}
                              </Button>
                            </PermissionGate>
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={cancelDisabled}
                              onClick={() => setCancelTarget(item)}
                              className={
                                cancelDisabled
                                  ? ""
                                  : "!text-on-error-container hover:!bg-error-container hover:!border-error/40 hover:!text-on-error-container"
                              }
                            >
                              {"Cancel"}
                            </Button>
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
            totalItems={filteredReservations.length}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
            itemLabel="reservations"
          />
        </div>
      </section>

      {cancelTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-reservation-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-4"
        >
          <div className="w-full max-w-md rounded-card border border-border bg-surface-card p-gutter-xl shadow-lg flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-1.5">
              <h2
                id="cancel-reservation-title"
                className="font-section text-section-heading text-on-surface"
              >
                Cancel Reservation
              </h2>
              <p className="font-body text-body-md text-on-surface-muted">
                {`Are you sure you want to cancel booking ${cancelTarget.bookingCode} for ${cancelTarget.guestName} (Room ${cancelTarget.roomNumber})?`}
              </p>
            </div>
            <div className="flex items-center justify-end gap-gutter-sm">
              <Button
                variant="secondary"
                size="sm"
                disabled={isCancelling}
                onClick={() => setCancelTarget(null)}
              >
                Keep Booking
              </Button>
              <Button
                variant="danger"
                size="sm"
                disabled={isCancelling}
                onClick={() => void handleConfirmCancel()}
              >
                {isCancelling ? "Cancelling..." : "Confirm Cancel"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div
          id="reservations-toast"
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
