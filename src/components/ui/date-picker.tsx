"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";

export type DatePickerProps = {
  value: string; // YYYY-MM-DD or ""
  onChange: (value: string) => void;
  placeholder?: string;
  min?: string; // YYYY-MM-DD
  max?: string; // YYYY-MM-DD
  disabled?: boolean;
  className?: string;
  id?: string;
  "aria-label"?: string;
};

const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function parseIsoDate(iso: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function toIsoDate(year: number, month: number, day: number): string {
  const m = String(month + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

function formatDisplayDate(iso: string): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return "";
  return `${String(parsed.day).padStart(2, "0")} ${SHORT_MONTHS[parsed.month]} ${parsed.year}`;
}

function getTodayIso(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

type CalendarCell = {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
};

function buildCalendarGrid(year: number, month: number): CalendarCell[] {
  const firstOfMonth = new Date(year, month, 1);
  // Convert JS Sunday=0..Saturday=6 to Monday=0..Sunday=6
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();

  const cells: CalendarCell[] = [];

  // Leading days from previous month
  const prevYear = month === 0 ? year - 1 : year;
  const prevMonth = month === 0 ? 11 : month - 1;
  for (let i = startOffset - 1; i >= 0; i -= 1) {
    const day = prevMonthDays - i;
    cells.push({
      iso: toIsoDate(prevYear, prevMonth, day),
      day,
      inCurrentMonth: false,
    });
  }

  // Current month days
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({
      iso: toIsoDate(year, month, day),
      day,
      inCurrentMonth: true,
    });
  }

  // Trailing days to complete the final week (35 or 42 cells)
  const nextYear = month === 11 ? year + 1 : year;
  const nextMonth = month === 11 ? 0 : month + 1;
  const totalCells = cells.length <= 35 ? 35 : 42;
  let nextDay = 1;
  while (cells.length < totalCells) {
    cells.push({
      iso: toIsoDate(nextYear, nextMonth, nextDay),
      day: nextDay,
      inCurrentMonth: false,
    });
    nextDay += 1;
  }

  return cells;
}

export function DatePicker({
  value,
  onChange,
  placeholder = "Select date",
  min,
  max,
  disabled = false,
  className = "",
  id,
  "aria-label": ariaLabel,
}: DatePickerProps) {
  const generatedId = useId();
  const triggerId = id ?? generatedId;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [popoverStyle, setPopoverStyle] = useState<CSSProperties>({
    position: "fixed",
    top: -9999,
    left: -9999,
  });

  const initialView = useMemo(() => {
    const parsed = parseIsoDate(value);
    if (parsed) return { year: parsed.year, month: parsed.month };
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }, [value]);

  const [viewYear, setViewYear] = useState(initialView.year);
  const [viewMonth, setViewMonth] = useState(initialView.month);
  const [viewMode, setViewMode] = useState<"days" | "months" | "years">("days");

  const todayIso = useMemo(() => getTodayIso(), []);
  const cells = useMemo(() => buildCalendarGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const yearPageStart = Math.floor(viewYear / 12) * 12;
  const yearGrid = useMemo(
    () => Array.from({ length: 12 }, (_, idx) => yearPageStart + idx),
    [yearPageStart],
  );

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const popoverWidth = 296;
    const popoverHeight = 330;
    const gap = 6;

    const spaceBelow = window.innerHeight - rect.bottom;
    const placeAbove = spaceBelow < popoverHeight && rect.top > popoverHeight;
    const top = placeAbove ? Math.max(8, rect.top - popoverHeight - gap) : rect.bottom + gap;

    let left = rect.left;
    if (left + popoverWidth > window.innerWidth - 8) {
      left = Math.max(8, rect.right - popoverWidth);
    }

    setPopoverStyle({
      position: "fixed",
      top,
      left,
      width: popoverWidth,
      zIndex: 60,
    });
  }, []);

  useEffect(() => {
    window.lucide?.createIcons();
  }, [open, value, viewMode]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handleReposition = () => updatePosition();

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [open, updatePosition]);

  function openCalendar() {
    if (disabled) return;
    if (!open) {
      const parsed = parseIsoDate(value);
      if (parsed) {
        setViewYear(parsed.year);
        setViewMonth(parsed.month);
      }
      setViewMode("days");
    }
    setOpen((prev) => !prev);
  }

  function handlePrev() {
    if (viewMode === "years") {
      setViewYear((y) => y - 12);
      return;
    }
    if (viewMode === "months") {
      setViewYear((y) => y - 1);
      return;
    }
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function handleNext() {
    if (viewMode === "years") {
      setViewYear((y) => y + 12);
      return;
    }
    if (viewMode === "months") {
      setViewYear((y) => y + 1);
      return;
    }
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function isDateDisabled(iso: string): boolean {
    if (min && iso < min) return true;
    if (max && iso > max) return true;
    return false;
  }

  function selectDate(iso: string) {
    if (isDateDisabled(iso)) return;
    onChange(iso);
    setOpen(false);
  }

  const displayText = formatDisplayDate(value);

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel ?? placeholder}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={openCalendar}
        className={`flex h-10 w-full items-center justify-between gap-2 rounded-control border border-border bg-surface-card px-gutter-md text-left text-body-md transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 ${
          disabled
            ? "cursor-not-allowed bg-surface-muted opacity-60"
            : "cursor-pointer hover:border-primary/50"
        }`}
      >
        <span className={`truncate ${displayText ? "text-on-surface" : "text-on-surface-muted"}`}>
          {displayText || placeholder}
        </span>
        <span className="flex shrink-0 items-center gap-1 text-on-surface-muted">
          {value && !disabled ? (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Clear date"
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
              }}
              className="inline-flex h-5 w-5 items-center justify-center rounded-full hover:bg-surface-muted hover:text-on-surface"
            >
              ×
            </span>
          ) : null}
          <span className="inline-flex items-center justify-center" aria-hidden="true">
            <i data-lucide="calendar" className="h-4 w-4" />
          </span>
        </span>
      </button>

      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={popoverRef}
              role="dialog"
              aria-label="Choose date"
              style={popoverStyle}
              className="rounded-card border border-border bg-surface-card p-4 shadow-lg select-none"
            >
              {/* Month / Year Header */}
              <div className="mb-3 flex items-center justify-between gap-1">
                <button
                  type="button"
                  aria-label={
                    viewMode === "years"
                      ? "Previous 12 years"
                      : viewMode === "months"
                        ? "Previous year"
                        : "Previous month"
                  }
                  onClick={handlePrev}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-on-surface-muted hover:bg-surface-muted hover:text-on-surface cursor-pointer"
                >
                  <span className="inline-flex items-center justify-center" aria-hidden="true">
                    <i data-lucide="chevron-left" className="h-4 w-4" />
                  </span>
                </button>

                <div className="flex min-w-0 items-center justify-center gap-1">
                  {viewMode !== "years" ? (
                    <button
                      type="button"
                      onClick={() => setViewMode((m) => (m === "months" ? "days" : "months"))}
                      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-control px-2 py-1 font-label text-sm font-semibold transition-colors cursor-pointer ${
                        viewMode === "months"
                          ? "bg-primary-container text-primary"
                          : "text-on-surface hover:bg-surface-muted"
                      }`}
                    >
                      <span>{MONTH_NAMES[viewMonth]}</span>
                      <span className="inline-flex items-center justify-center" aria-hidden="true">
                        <i data-lucide="chevron-down" className="h-3.5 w-3.5 opacity-70" />
                      </span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => setViewMode((m) => (m === "years" ? "days" : "years"))}
                    className={`inline-flex items-center gap-1 whitespace-nowrap rounded-control px-2 py-1 font-label text-sm font-semibold tabular-nums transition-colors cursor-pointer ${
                      viewMode === "years"
                        ? "bg-primary-container text-primary"
                        : "text-on-surface hover:bg-surface-muted"
                    }`}
                  >
                    <span>
                      {viewMode === "years"
                        ? `${yearPageStart}–${yearPageStart + 11}`
                        : viewYear}
                    </span>
                    <span className="inline-flex items-center justify-center" aria-hidden="true">
                      <i data-lucide="chevron-down" className="h-3.5 w-3.5 opacity-70" />
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  aria-label={
                    viewMode === "years"
                      ? "Next 12 years"
                      : viewMode === "months"
                        ? "Next year"
                        : "Next month"
                  }
                  onClick={handleNext}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-on-surface-muted hover:bg-surface-muted hover:text-on-surface cursor-pointer"
                >
                  <span className="inline-flex items-center justify-center" aria-hidden="true">
                    <i data-lucide="chevron-right" className="h-4 w-4" />
                  </span>
                </button>
              </div>

              {viewMode === "months" ? (
                <div className="grid grid-cols-3 gap-2 py-2">
                  {SHORT_MONTHS.map((shortName, index) => {
                    const isActive = index === viewMonth;
                    return (
                      <button
                        key={shortName}
                        type="button"
                        onClick={() => {
                          setViewMonth(index);
                          setViewMode("days");
                        }}
                        className={`h-10 rounded-lg font-label text-sm transition-colors cursor-pointer ${
                          isActive
                            ? "border-2 border-primary bg-primary-container/30 font-semibold text-primary"
                            : "font-medium text-on-surface hover:bg-surface-muted"
                        }`}
                      >
                        {shortName}
                      </button>
                    );
                  })}
                </div>
              ) : viewMode === "years" ? (
                <div className="grid grid-cols-3 gap-2 py-2">
                  {yearGrid.map((year) => {
                    const isActive = year === viewYear;
                    return (
                      <button
                        key={year}
                        type="button"
                        onClick={() => {
                          setViewYear(year);
                          setViewMode("days");
                        }}
                        className={`h-10 rounded-lg font-label text-sm tabular-nums transition-colors cursor-pointer ${
                          isActive
                            ? "border-2 border-primary bg-primary-container/30 font-semibold text-primary"
                            : "font-medium text-on-surface hover:bg-surface-muted"
                        }`}
                      >
                        {year}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <>
                  {/* Weekday Labels */}
                  <div className="mb-1 grid grid-cols-7 text-center">
                    {WEEKDAYS.map((day) => (
                      <span
                        key={day}
                        className="py-1 text-[11px] font-medium uppercase tracking-wider text-on-surface-muted"
                      >
                        {day}
                      </span>
                    ))}
                  </div>

                  {/* Days Grid */}
                  <div className="grid grid-cols-7 gap-y-1 text-center">
                    {cells.map((cell) => {
                      const selected = value === cell.iso;
                      const isToday = todayIso === cell.iso;
                      const cellDisabled = isDateDisabled(cell.iso);

                      return (
                        <button
                          key={cell.iso}
                          type="button"
                          disabled={cellDisabled}
                          onClick={() => selectDate(cell.iso)}
                          aria-label={formatDisplayDate(cell.iso)}
                          aria-pressed={selected}
                          className={`mx-auto inline-flex h-9 w-9 items-center justify-center rounded-lg text-sm tabular-nums transition-colors ${
                            cellDisabled
                              ? "cursor-not-allowed text-on-surface-muted/30"
                              : selected
                                ? "border-2 border-primary bg-primary-container/30 font-semibold text-primary shadow-xs cursor-pointer"
                                : !cell.inCurrentMonth
                                  ? "text-on-surface-muted/40 hover:bg-surface-muted hover:text-on-surface cursor-pointer"
                                  : isToday
                                    ? "bg-surface-muted font-semibold text-primary hover:bg-primary-container/40 cursor-pointer"
                                    : "font-medium text-on-surface hover:bg-surface-muted cursor-pointer"
                          }`}
                        >
                          {cell.day}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {/* Quick Actions */}
              <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5 text-xs">
                <button
                  type="button"
                  disabled={isDateDisabled(todayIso)}
                  onClick={() => selectDate(todayIso)}
                  className="font-medium text-primary hover:underline disabled:opacity-40 cursor-pointer"
                >
                  Today
                </button>
                {value ? (
                  <button
                    type="button"
                    onClick={() => {
                      onChange("");
                      setOpen(false);
                    }}
                    className="font-medium text-on-surface-muted hover:text-on-surface cursor-pointer"
                  >
                    Clear
                  </button>
                ) : null}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
