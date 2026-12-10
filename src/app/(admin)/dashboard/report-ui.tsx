"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { dashboardDateKey } from "@/lib/dashboard/dashboard-metrics";

export type ReportPeriod = "today" | "7d" | "30d" | "month" | "custom";

export const REPORT_INR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export const REPORT_NUMBER = new Intl.NumberFormat("en-IN");

export const REPORT_SELECT_CLASS = "h-10 cursor-pointer pl-gutter-md pr-9 text-sm";

export function shiftDateKey(value: string, days: number): string {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(
    date.getUTCDate(),
  ).padStart(2, "0")}`;
}

export function resolveReportDateRange(
  period: ReportPeriod,
  customStart: string,
  customEnd: string,
): { startDate: string; endDate: string; daysCount: number; label: string } {
  const today = dashboardDateKey(new Date());
  let startDate = today;
  let endDate = today;
  let label = "Today";

  if (period === "7d") {
    startDate = shiftDateKey(today, -6);
    label = "7d";
  } else if (period === "30d") {
    startDate = shiftDateKey(today, -29);
    label = "30d";
  } else if (period === "month") {
    startDate = `${today.slice(0, 7)}-01`;
    label = "This Month";
  } else if (period === "custom") {
    startDate = customStart || shiftDateKey(today, -29);
    endDate = customEnd || today;
    if (startDate > endDate) {
      const swap = startDate;
      startDate = endDate;
      endDate = swap;
    }
    label = `${startDate} to ${endDate}`;
  }

  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  const daysCount = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1);

  return { startDate, endDate, daysCount, label };
}

export function diffDaysInclusive(startIso: string, endIso: string): number {
  const s = Date.parse(`${startIso.slice(0, 10)}T00:00:00Z`);
  const e = Date.parse(`${endIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(s) || Number.isNaN(e)) return 1;
  return Math.max(1, Math.round((e - s) / 86400000));
}

export function downloadReportCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? "");
    return `"${str.replace(/"/g, '""')}"`;
  };
  const csvContent = [headers, ...rows]
    .map((row) => row.map(escapeCell).join(","))
    .join("\r\n");
  const blob = new Blob([`\uFEFF${csvContent}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function DownloadIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-4 w-4"
    >
      <path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </svg>
  );
}

export function ReportPermissionDenied({ title }: { title: string }) {
  return (
    <main className="min-h-screen bg-surface px-gutter-lg py-gutter-xl sm:px-gutter-2xl">
      <div className="mx-auto max-w-4xl rounded-card border border-border bg-surface-card p-gutter-2xl text-center">
        <h1 className="font-title text-page-title text-on-surface">{title}</h1>
        <p className="mt-2 font-body text-body-md text-on-surface-muted">
          You don&apos;t have permission to view this report. Contact your administrator to request access.
        </p>
      </div>
    </main>
  );
}

export function ReportHeader({
  title,
  subtitle,
  onExport,
  exportLabel = "Export CSV",
  exportVariant = "secondary",
  extraAction,
}: {
  title: string;
  subtitle: string;
  onExport: () => void;
  exportLabel?: string;
  exportVariant?: "primary" | "secondary";
  extraAction?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-gutter-lg sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-gutter-xs">
        <h1 className="font-title text-page-title text-on-surface">{title}</h1>
        <p className="font-body text-body-md text-on-surface-muted">{subtitle}</p>
      </div>
      <div className="flex flex-wrap items-center gap-gutter-sm">
        {extraAction}
        <Button
          type="button"
          variant={exportVariant}
          size="md"
          onClick={onExport}
          className="h-10 cursor-pointer gap-2"
        >
          <DownloadIcon />
          {exportLabel}
        </Button>
      </div>
    </header>
  );
}

export function ReportKpiCard({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <article className="rounded-card border border-border bg-surface-card p-gutter-xl">
      <p className="font-supporting text-supporting-sm text-on-surface-muted">{label}</p>
      <p
        className={`mt-2 font-kpi text-kpi-value tabular-nums ${
          highlight ? "text-primary" : "text-on-surface"
        }`}
      >
        {value}
      </p>
    </article>
  );
}

export function DateRangeInputs({
  startDate,
  endDate,
  onStartChange,
  onEndChange,
}: {
  startDate: string;
  endDate: string;
  onStartChange: (value: string) => void;
  onEndChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-gutter-sm">
      <input
        type="date"
        aria-label="From date"
        value={startDate}
        onChange={(e) => onStartChange(e.target.value)}
        className="h-10 cursor-pointer rounded-control border border-border bg-surface-card px-gutter-md text-sm text-on-surface focus:border-primary focus:outline-none"
      />
      <span className="text-xs text-on-surface-muted">to</span>
      <input
        type="date"
        aria-label="To date"
        value={endDate}
        onChange={(e) => onEndChange(e.target.value)}
        className="h-10 cursor-pointer rounded-control border border-border bg-surface-card px-gutter-md text-sm text-on-surface focus:border-primary focus:outline-none"
      />
    </div>
  );
}

export function ReportTableCard({
  filters,
  columns,
  rows,
  emptyText,
  highlightLastColumn = false,
  highlightColumnIndex,
  footer,
}: {
  filters: ReactNode;
  columns: string[];
  rows: (string | number)[][];
  emptyText: string;
  highlightLastColumn?: boolean;
  highlightColumnIndex?: number;
  footer?: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-card border border-border bg-surface-card">
      <div className="flex flex-wrap items-center gap-gutter-md border-b border-border px-gutter-xl py-gutter-lg">
        {filters}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead className="border-b border-border bg-surface text-xs text-on-surface-muted">
            <tr>
              {columns.map((col, idx) => (
                <th
                  key={col}
                  className={`whitespace-nowrap px-gutter-xl py-gutter-md font-medium ${
                    idx === columns.length - 1 ? "text-right" : ""
                  }`}
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.length > 0 ? (
              rows.map((row, rowIdx) => (
                <tr key={rowIdx} className="text-sm hover:bg-surface/40">
                  {row.map((cell, cellIdx) => {
                    const isFirst = cellIdx === 0;
                    const isLast = cellIdx === row.length - 1;
                    const isHighlighted =
                      (highlightLastColumn && isLast) || highlightColumnIndex === cellIdx;
                    return (
                      <td
                        key={cellIdx}
                        className={`whitespace-nowrap px-gutter-xl py-gutter-md tabular-nums ${
                          isLast ? "text-right" : ""
                        } ${
                          isFirst
                            ? "font-medium text-on-surface"
                            : isHighlighted
                              ? "font-medium text-primary"
                              : "text-on-surface"
                        }`}
                      >
                        {cell}
                      </td>
                    );
                  })}
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-gutter-xl py-10 text-center text-sm text-on-surface-muted"
                >
                  {emptyText}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {footer ? <div className="border-t border-border px-gutter-xl py-gutter-md">{footer}</div> : null}
    </section>
  );
}
