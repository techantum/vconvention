"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { Pagination } from "@/components/ui/pagination";
import { SmartSelect, type SmartSelectOption } from "../all-reservations/page-content";

type HotelOptionDto = {
  id: string;
  name: string;
  code: string;
};

type CategoryOptionDto = {
  id: string;
  name: string;
  code: string;
};

type CalendarCellStatus =
  | "available"
  | "checked_in"
  | "reserved"
  | "cleaning"
  | "maintenance";

type CalendarCellDto = {
  date: string;
  status: CalendarCellStatus;
  label: string;
  nightlyRate: number;
  bookingId?: string;
  bookingCode?: string;
};

type CalendarRoomRowDto = {
  roomId: string;
  roomNumber: string;
  floor: string;
  categoryId: string;
  categoryName: string;
  cells: CalendarCellDto[];
};

type AvailabilityCalendarResponse = {
  hotels: HotelOptionDto[];
  selectedHotelId: string | null;
  categories: CategoryOptionDto[];
  startDate: string;
  endDate: string;
  today: string;
  dates: string[];
  rooms: CalendarRoomRowDto[];
};

class ApiRequestError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

async function apiJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { credentials: "same-origin", cache: "no-store" });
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

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function shiftIsoDays(isoDate: string, days: number): string {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function formatDayHeader(isoDate: string): string {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
}

function formatRangeLabel(dates: readonly string[], startDate: string): string {
  const firstIso = dates[0] ?? startDate;
  const lastIso = dates[dates.length - 1] ?? shiftIsoDays(firstIso, 6);
  const startDt = new Date(`${firstIso}T00:00:00Z`);
  const endDt = new Date(`${lastIso}T00:00:00Z`);
  if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime())) {
    return `${firstIso} – ${lastIso}`;
  }
  const startPart = startDt.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
  const endPart = endDt.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return `${startPart} – ${endPart}`;
}

function cellPillClass(status: CalendarCellStatus): string {
  switch (status) {
    case "checked_in":
      return "inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-info-container text-on-info-container font-supporting text-supporting-sm truncate";
    case "reserved":
      return "inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-primary-container text-on-primary-container font-supporting text-supporting-sm truncate";
    case "cleaning":
      return "inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-warning-container text-on-warning-container font-supporting text-supporting-sm truncate";
    case "maintenance":
      return "inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-error-container text-on-error-container font-supporting text-supporting-sm truncate";
    case "available":
    default:
      return "inline-flex w-full justify-center px-2 py-1.5 rounded-control bg-success-container text-on-success-container font-supporting text-supporting-sm tabular-nums";
  }
}

export function AvailabilityCalendarContent() {
  const router = useRouter();
  const rangeWrapperRef = useRef<HTMLDivElement>(null);

  const [hotels, setHotels] = useState<HotelOptionDto[]>([]);
  const [selectedHotelId, setSelectedHotelId] = useState("");
  const [categories, setCategories] = useState<CategoryOptionDto[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState("all");
  const [startDate, setStartDate] = useState(() => getLocalTodayIso());
  const [endDate, setEndDate] = useState(() => shiftIsoDays(getLocalTodayIso(), 6));
  const [todayIso, setTodayIso] = useState(() => getLocalTodayIso());
  const [dates, setDates] = useState<string[]>(() => {
    const base = getLocalTodayIso();
    return Array.from({ length: 7 }, (_, i) => shiftIsoDays(base, i));
  });
  const [rooms, setRooms] = useState<CalendarRoomRowDto[]>([]);

  const [rangePickerOpen, setRangePickerOpen] = useState(false);
  const [draftFromDate, setDraftFromDate] = useState(() => getLocalTodayIso());
  const [draftToDate, setDraftToDate] = useState(() => shiftIsoDays(getLocalTodayIso(), 6));
  const [rangeError, setRangeError] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const loadCalendar = useCallback(
    async (opts: { hotelId?: string; categoryId?: string; startDate: string; endDate: string }) => {
      setLoading(true);
      setErrorBanner(null);
      try {
        const params = new URLSearchParams();
        if (opts.hotelId) params.set("hotelId", opts.hotelId);
        if (opts.categoryId && opts.categoryId !== "all") {
          params.set("categoryId", opts.categoryId);
        }
        if (opts.startDate) params.set("startDate", opts.startDate);
        if (opts.endDate) params.set("endDate", opts.endDate);

        const data = await apiJson<AvailabilityCalendarResponse>(
          `/api/availability-calendar?${params.toString()}`,
        );

        setHotels(data.hotels ?? []);
        setSelectedHotelId(data.selectedHotelId ?? "");
        setCategories(data.categories ?? []);
        setStartDate(data.startDate);
        setEndDate(data.endDate);
        setTodayIso(data.today);
        setDates(data.dates ?? []);
        setRooms(data.rooms ?? []);

        if (
          opts.categoryId &&
          opts.categoryId !== "all" &&
          !(data.categories ?? []).some((c) => c.id === opts.categoryId)
        ) {
          setSelectedCategoryId("all");
        }
      } catch (err: unknown) {
        if (err instanceof ApiRequestError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setErrorBanner(err instanceof Error ? err.message : "Failed to load availability calendar.");
      } finally {
        setLoading(false);
      }
    },
    [router],
  );

  useEffect(() => {
    let active = true;
    const initialStart = getLocalTodayIso();
    const initialEnd = shiftIsoDays(initialStart, 6);
    void Promise.resolve().then(() => {
      if (!active) return;
      return loadCalendar({ startDate: initialStart, endDate: initialEnd });
    });
    return () => {
      active = false;
    };
  }, [loadCalendar]);

  useEffect(() => {
    if (!rangePickerOpen) return;
    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as Node | null;
      if (rangeWrapperRef.current && target && !rangeWrapperRef.current.contains(target)) {
        setRangePickerOpen(false);
        setRangeError(null);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setRangePickerOpen(false);
        setRangeError(null);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [rangePickerOpen]);

  const hotelOptions = useMemo<SmartSelectOption[]>(() => {
    return hotels.map((h) => ({ value: h.id, label: h.name }));
  }, [hotels]);

  const categoryOptions = useMemo<SmartSelectOption[]>(() => {
    return [
      { value: "all", label: "All Categories" },
      ...categories.map((c) => ({ value: c.id, label: c.name })),
    ];
  }, [categories]);

  const totalPages = Math.max(1, Math.ceil(rooms.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginatedRooms = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return rooms.slice(start, start + pageSize);
  }, [pageSize, rooms, safePage]);

  function handleHotelChange(nextHotelId: string) {
    setSelectedHotelId(nextHotelId);
    setSelectedCategoryId("all");
    setPage(1);
    void loadCalendar({
      hotelId: nextHotelId,
      categoryId: "all",
      startDate,
      endDate,
    });
  }

  function handleCategoryChange(nextCategoryId: string) {
    setSelectedCategoryId(nextCategoryId);
    setPage(1);
    void loadCalendar({
      hotelId: selectedHotelId || undefined,
      categoryId: nextCategoryId,
      startDate,
      endDate,
    });
  }

  function applyRange(nextFrom: string, nextTo: string) {
    setStartDate(nextFrom);
    setEndDate(nextTo);
    setRangePickerOpen(false);
    setRangeError(null);
    setPage(1);
    void loadCalendar({
      hotelId: selectedHotelId || undefined,
      categoryId: selectedCategoryId,
      startDate: nextFrom,
      endDate: nextTo,
    });
  }

  function handlePreviousWeek() {
    const nextStart = shiftIsoDays(startDate, -7);
    const nextEnd = shiftIsoDays(nextStart, 6);
    applyRange(nextStart, nextEnd);
  }

  function handleNextWeek() {
    const nextStart = shiftIsoDays(endDate, 1);
    const nextEnd = shiftIsoDays(nextStart, 6);
    applyRange(nextStart, nextEnd);
  }

  function handleToggleRangePicker() {
    if (rangePickerOpen) {
      setRangePickerOpen(false);
      setRangeError(null);
      return;
    }
    setDraftFromDate(startDate);
    setDraftToDate(endDate);
    setRangeError(null);
    setRangePickerOpen(true);
  }

  function validateDraftRange(fromVal: string, toVal: string): string | null {
    if (!fromVal || !toVal) {
      return "Please select both From Date and To Date.";
    }
    if (toVal < fromVal) {
      return "To Date cannot be earlier than From Date.";
    }
    const diffDays =
      Math.floor(
        (Date.parse(`${toVal}T00:00:00Z`) - Date.parse(`${fromVal}T00:00:00Z`)) / 86_400_000,
      ) + 1;
    if (diffDays > 31) {
      return "Date range cannot exceed 31 days.";
    }
    return null;
  }

  function handleApplyDraftRange(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationError = validateDraftRange(draftFromDate, draftToDate);
    if (validationError) {
      setRangeError(validationError);
      return;
    }
    applyRange(draftFromDate, draftToDate);
  }

  function handleResetToCurrentWeek() {
    const weekStart = getLocalTodayIso();
    const weekEnd = shiftIsoDays(weekStart, 6);
    applyRange(weekStart, weekEnd);
  }

  const rangeLabel = useMemo(() => formatRangeLabel(dates, startDate), [dates, startDate]);

  return (
    <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h1
            data-design-text-token="page-title"
            className="font-title text-page-title text-on-surface"
          >
            {"Availability Calendar"}
          </h1>
          <p
            data-design-text-token="body-md"
            className="font-body text-body-md text-on-surface-muted"
          >
            {"Track room occupancy, upcoming check-ins, and live availability across dates."}
          </p>
        </div>
        <div className="flex flex-wrap sm:flex-nowrap items-center justify-end self-end lg:self-auto gap-gutter-sm lg:shrink-0">
          <div
            data-component-id="select-native"
            data-component-type="select"
            data-component-variant="native"
            className="relative inline-flex items-center"
          >
            <SmartSelect
              id="calendar-hotel"
              ariaLabel="Select Hotel"
              value={selectedHotelId}
              options={hotelOptions}
              placeholder="Select Hotel"
              disabled={hotels.length === 0}
              onChange={handleHotelChange}
              wrapperClassName="relative min-w-[150px] max-w-[195px]"
            />
          </div>
          <div
            data-component-id="select-native"
            data-component-type="select"
            data-component-variant="native"
            className="relative inline-flex items-center"
          >
            <SmartSelect
              id="calendar-category"
              ariaLabel="Filter by Room Category"
              value={selectedCategoryId}
              options={categoryOptions}
              onChange={handleCategoryChange}
              wrapperClassName="relative min-w-[135px] max-w-[170px]"
            />
          </div>
          <div ref={rangeWrapperRef} className="relative">
            <div className="inline-flex items-center rounded-control border border-border bg-surface-card h-10 overflow-hidden">
              <button
                type="button"
                aria-label="Previous 7 days"
                onClick={handlePreviousWeek}
                className="h-10 w-10 inline-flex items-center justify-center text-on-surface-muted hover:bg-surface-muted hover:text-on-surface border-r border-border"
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
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </button>
              <button
                type="button"
                onClick={handleToggleRangePicker}
                aria-label="Select calendar date range"
                aria-expanded={rangePickerOpen}
                title="Click to select From Date and To Date"
                className="h-10 px-gutter-md inline-flex items-center font-label text-label-md text-on-surface tabular-nums whitespace-nowrap hover:bg-surface-muted transition-colors"
              >
                {rangeLabel}
              </button>
              <button
                type="button"
                aria-label="Next 7 days"
                onClick={handleNextWeek}
                className="h-10 w-10 inline-flex items-center justify-center text-on-surface-muted hover:bg-surface-muted hover:text-on-surface border-l border-border"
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
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </button>
            </div>

            {rangePickerOpen ? (
              <form
                onSubmit={handleApplyDraftRange}
                className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 z-40 w-72 rounded-card border border-border bg-surface-card p-gutter-lg shadow-lg flex flex-col gap-gutter-md"
              >
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-on-surface">
                    Select Date Range
                  </span>
                  <button
                    type="button"
                    onClick={handleResetToCurrentWeek}
                    className="font-supporting text-supporting-sm text-primary hover:underline"
                  >
                    Default 7 Days
                  </button>
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="calendar-from-date"
                    className="font-label text-label-md text-on-surface"
                  >
                    From Date
                  </label>
                  <input
                    id="calendar-from-date"
                    type="date"
                    value={draftFromDate}
                    onChange={(e) => {
                      const nextFrom = e.target.value;
                      setDraftFromDate(nextFrom);
                      setRangeError(validateDraftRange(nextFrom, draftToDate));
                    }}
                    className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="calendar-to-date"
                    className="font-label text-label-md text-on-surface"
                  >
                    To Date
                  </label>
                  <input
                    id="calendar-to-date"
                    type="date"
                    value={draftToDate}
                    onChange={(e) => {
                      const nextTo = e.target.value;
                      setDraftToDate(nextTo);
                      setRangeError(validateDraftRange(draftFromDate, nextTo));
                    }}
                    className={`h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border font-body text-body-md focus:outline-none ${
                      rangeError
                        ? "border-error focus:border-error focus:ring-2 focus:ring-error/20"
                        : "border-border focus:border-primary focus:ring-2 focus:ring-primary/20"
                    }`}
                  />
                </div>

                {rangeError ? (
                  <p
                    role="alert"
                    className="font-supporting text-supporting-sm text-on-error-container"
                  >
                    {rangeError}
                  </p>
                ) : null}

                <div className="flex items-center justify-end gap-gutter-sm pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setRangePickerOpen(false);
                      setRangeError(null);
                    }}
                    className="h-9 px-gutter-md rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-9 px-gutter-md rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
                  >
                    Apply
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        </div>
      </div>

      {errorBanner ? (
        <div
          role="alert"
          className="px-gutter-lg py-gutter-md rounded-control border border-error/30 bg-error-container text-on-error-container font-body text-body-md flex items-center justify-between gap-gutter-md"
        >
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() =>
              void loadCalendar({
                hotelId: selectedHotelId || undefined,
                categoryId: selectedCategoryId,
                startDate,
                endDate,
              })
            }
            className="px-3 py-1 rounded-control border border-error/30 bg-surface-card text-on-surface font-label text-label-md hover:bg-surface-muted"
          >
            Retry
          </button>
        </div>
      ) : null}

      <div className="bg-surface-card border border-border rounded-card px-gutter-xl py-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-gutter-lg">
          <span className="inline-flex items-center gap-gutter-sm">
            <span className="w-2.5 h-2.5 rounded-full bg-success" aria-hidden="true"></span>
            <span data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
              {"Available"}
            </span>
          </span>
          <span className="inline-flex items-center gap-gutter-sm">
            <span className="w-2.5 h-2.5 rounded-full bg-info" aria-hidden="true"></span>
            <span data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
              {"Checked In"}
            </span>
          </span>
          <span className="inline-flex items-center gap-gutter-sm">
            <span className="w-2.5 h-2.5 rounded-full bg-primary" aria-hidden="true"></span>
            <span data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
              {"Reserved / Confirmed"}
            </span>
          </span>
          <span className="inline-flex items-center gap-gutter-sm">
            <span className="w-2.5 h-2.5 rounded-full bg-warning" aria-hidden="true"></span>
            <span data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
              {"Cleaning / Inspection"}
            </span>
          </span>
          <span className="inline-flex items-center gap-gutter-sm">
            <span className="w-2.5 h-2.5 rounded-full bg-error" aria-hidden="true"></span>
            <span data-design-text-token="label-md" className="font-label text-label-md text-on-surface">
              {"Maintenance"}
            </span>
          </span>
        </div>
        <PermissionGate permission="walk_in_booking.view">
          <button
            type="button"
            onClick={() => router.push("/dashboard/walk-in-booking")}
            data-component-id="button-with-icon"
            data-component-type="button"
            data-component-variant="with-icon"
            className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover transition-colors duration-state-change cursor-pointer"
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
              {"Book Available Room"}
            </span>
          </button>
        </PermissionGate>
      </div>

      <section aria-label="Room Availability Matrix">
        <div className="bg-surface-card border border-border rounded-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface border-b border-border">
                <tr>
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-lg font-label text-label-md text-on-surface-muted whitespace-nowrap w-48"
                  >
                    <span data-design-text-token="label-md">{"Room / Category"}</span>
                  </th>
                  {dates.map((iso) => {
                    const isToday = iso === todayIso;
                    return (
                      <th
                        key={iso}
                        scope="col"
                        className={`py-gutter-md px-gutter-md font-label text-label-md text-center whitespace-nowrap ${
                          isToday
                            ? "text-primary bg-primary-container/50"
                            : "text-on-surface-muted"
                        }`}
                      >
                        <span data-design-text-token="label-md">{formatDayHeader(iso)}</span>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loading ? (
                  <tr>
                    <td
                      colSpan={dates.length + 1}
                      className="py-10 px-gutter-lg text-center font-body text-body-md text-on-surface-muted"
                    >
                      Loading availability calendar...
                    </td>
                  </tr>
                ) : paginatedRooms.length === 0 ? (
                  <tr>
                    <td
                      colSpan={dates.length + 1}
                      className="py-10 px-gutter-lg text-center font-body text-body-md text-on-surface-muted"
                    >
                      No rooms found for the selected hotel and category.
                    </td>
                  </tr>
                ) : (
                  paginatedRooms.map((room) => (
                    <tr key={room.roomId}>
                      <td className="py-gutter-md px-gutter-lg whitespace-nowrap border-r border-border">
                        <p
                          data-design-text-token="label-md"
                          className="font-label text-label-md text-on-surface"
                        >
                          {`Room ${room.roomNumber}`}
                        </p>
                        <p
                          data-design-text-token="supporting-sm"
                          className="font-supporting text-supporting-sm text-on-surface-muted"
                        >
                          {room.categoryName}
                        </p>
                      </td>
                      {room.cells.map((cell) => {
                        const isToday = cell.date === todayIso;
                        const tdClass = isToday
                          ? "p-gutter-sm text-center bg-primary-container/20"
                          : "p-gutter-sm text-center";
                        return (
                          <td key={`${room.roomId}-${cell.date}`} className={tdClass}>
                            {cell.status === "available" ? (
                              <PermissionGate
                                permission="walk_in_booking.view"
                                fallback={
                                  <span className={cellPillClass(cell.status)} title={cell.label}>
                                    {cell.label}
                                  </span>
                                }
                              >
                                <button
                                  type="button"
                                  onClick={() => router.push("/dashboard/walk-in-booking")}
                                  title={`Room ${room.roomNumber} available on ${cell.date} — Click to book`}
                                  className={`${cellPillClass(cell.status)} hover:opacity-90 cursor-pointer`}
                                >
                                  {cell.label}
                                </button>
                              </PermissionGate>
                            ) : cell.bookingId ? (
                              <PermissionGate
                                permission={["all_reservations.update", "reservations_check_in.update"]}
                                fallback={
                                  <span className={cellPillClass(cell.status)} title={cell.label}>
                                    {cell.label}
                                  </span>
                                }
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    router.push(
                                      `/dashboard/edit-reservation?id=${encodeURIComponent(cell.bookingId!)}`,
                                    )
                                  }
                                  title={`${cell.bookingCode ? `${cell.bookingCode} • ` : ""}${cell.label}`}
                                  className={`${cellPillClass(cell.status)} hover:opacity-90 cursor-pointer`}
                                >
                                  {cell.label}
                                </button>
                              </PermissionGate>
                            ) : (
                              <span className={cellPillClass(cell.status)} title={cell.label}>
                                {cell.label}
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            page={safePage}
            pageSize={pageSize}
            totalItems={rooms.length}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
            itemLabel="rooms"
          />
        </div>
      </section>
    </main>
  );
}
