"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";

export type AuditLogRow = {
  id: string;
  userId: string | null;
  userName: string | null;
  userEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  hotelId: string | null;
  hotelName: string | null;
  createdAtIso: string;
  formattedTime: string;
};

const controlClass =
  "h-10 rounded-control border border-border bg-surface-card px-gutter-md text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

function getUserOptionValue(row: AuditLogRow): string {
  return row.userId ?? "__system__";
}

function getUserDisplayLabel(row: AuditLogRow): string {
  if (!row.userId) return "System";
  return row.userName ?? row.userEmail ?? row.userId.slice(0, 8);
}

function toIstDateKey(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Kolkata",
  }).formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "";
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";
  return year && month && day ? `${year}-${month}-${day}` : "";
}

export function AuditLogsClient({
  rows,
  selectedUserId,
  selectedUserLabel,
}: {
  rows: AuditLogRow[];
  selectedUserId?: string;
  selectedUserLabel?: string;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [userFilter, setUserFilter] = useState("all");
  const [hotelFilter, setHotelFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const userOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of rows) {
      const key = getUserOptionValue(row);
      if (!map.has(key)) {
        map.set(key, getUserDisplayLabel(row));
      }
    }
    return [...map.entries()]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [rows]);

  const hotelOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const row of rows) {
      unique.add(row.hotelName ?? "Global");
    }
    return [...unique].sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return rows.filter((row) => {
      if (userFilter !== "all" && getUserOptionValue(row) !== userFilter) {
        return false;
      }

      const hotelLabel = row.hotelName ?? "Global";
      if (hotelFilter !== "all" && hotelLabel !== hotelFilter) {
        return false;
      }

      if (fromDate || toDate) {
        const rowDate = toIstDateKey(row.createdAtIso);
        if (!rowDate) return false;
        if (fromDate && rowDate < fromDate) return false;
        if (toDate && rowDate > toDate) return false;
      }

      if (q) {
        const hay = [
          row.userName,
          row.userEmail,
          row.userId,
          row.action,
          row.entityType,
          row.entityId,
          hotelLabel,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [rows, userFilter, hotelFilter, fromDate, toDate, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(
    () => filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredRows, pageSize, safePage],
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    userFilter !== "all" ||
    hotelFilter !== "all" ||
    fromDate.length > 0 ||
    toDate.length > 0;

  function resetFilters() {
    setSearchQuery("");
    setUserFilter("all");
    setHotelFilter("all");
    setFromDate("");
    setToDate("");
    setPage(1);
  }

  return (
    <main className="flex-1 min-w-0 bg-surface p-gutter-xl">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-gutter-xl">
        <header className="flex flex-col gap-gutter-md sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-title text-page-title text-on-surface">
              {selectedUserId ? "User Activity History" : "Audit Logs"}
            </h1>
            <p className="mt-1 font-body text-body-md text-on-surface-muted">
              {selectedUserLabel
                ? `Showing activity and sign-in history for ${selectedUserLabel}.`
                : "Live user activity, sign-in history, and role/permission audit trail."}
            </p>
          </div>
          {selectedUserId ? (
            <Link
              href="/dashboard/audit-logs"
              className="inline-flex h-10 items-center rounded-control border border-border bg-surface-card px-gutter-md text-body-md text-on-surface hover:bg-surface-muted"
            >
              Show All Activity
            </Link>
          ) : null}
        </header>

        <section className="rounded-card border border-border bg-surface-card">
          {/* Filter Bar */}
          <div className="sticky top-16 z-10 flex flex-wrap items-end gap-gutter-md rounded-t-card border-b border-border bg-surface-card/95 p-gutter-lg backdrop-blur-sm">
            <label className="flex min-w-[240px] flex-[2] flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface">Search Logs</span>
              <span className="relative block">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  className="pointer-events-none absolute left-gutter-md top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-muted"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search by user, action, entity, or hotel..."
                  className={`${controlClass} w-full pl-10`}
                />
              </span>
            </label>

            <label className="flex min-w-[160px] flex-1 flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface">User</span>
              <Select
                aria-label="Filter by user"
                value={userFilter}
                onChange={(e) => {
                  setUserFilter(e.target.value);
                  setPage(1);
                }}
                className={`${controlClass} w-full`}
              >
                <option value="all">All Users</option>
                {userOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </label>

            <label className="flex min-w-[160px] flex-1 flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface">Hotel</span>
              <Select
                aria-label="Filter by hotel"
                value={hotelFilter}
                onChange={(e) => {
                  setHotelFilter(e.target.value);
                  setPage(1);
                }}
                className={`${controlClass} w-full`}
              >
                <option value="all">All Hotels</option>
                {hotelOptions.map((hotel) => (
                  <option key={hotel} value={hotel}>
                    {hotel}
                  </option>
                ))}
              </Select>
            </label>

            <div className="flex min-w-[160px] flex-1 flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface">From Date</span>
              <DatePicker
                aria-label="From Date"
                value={fromDate}
                max={toDate || undefined}
                onChange={(val) => {
                  setFromDate(val);
                  setPage(1);
                }}
                placeholder="Start date"
              />
            </div>

            <div className="flex min-w-[160px] flex-1 flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface">To Date</span>
              <DatePicker
                aria-label="To Date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(val) => {
                  setToDate(val);
                  setPage(1);
                }}
                placeholder="End date"
              />
            </div>

            {hasActiveFilters ? (
              <Button type="button" variant="secondary" size="md" onClick={resetFilters}>
                Clear Filters
              </Button>
            ) : null}
          </div>

          {/* Results summary */}
          <div className="flex items-center justify-between border-b border-border/60 bg-surface/30 px-4 py-2 text-xs text-on-surface-muted">
            <span>
              Showing <strong className="font-medium text-on-surface">{filteredRows.length}</strong>{" "}
              of <strong className="font-medium text-on-surface">{rows.length}</strong> audit log
              entries
            </span>
          </div>

          <div className="overflow-x-auto rounded-b-card">
            <table className="w-full border-collapse text-left">
              <thead className="bg-surface text-xs text-on-surface-muted">
                <tr>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Timestamp</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">User</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Action</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Entity</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Hotel</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {paginatedRows.length ? (
                  paginatedRows.map((row) => (
                    <tr key={row.id} className="text-sm hover:bg-surface-muted/40">
                      <td className="whitespace-nowrap px-4 py-3 text-on-surface-muted">
                        {row.formattedTime}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-on-surface">
                        {row.userId ? (
                          <Link
                            href={`/dashboard/audit-logs?userId=${encodeURIComponent(row.userId)}`}
                            className="font-medium text-primary hover:underline"
                          >
                            {row.userName ?? row.userEmail ?? row.userId.slice(0, 8)}
                          </Link>
                        ) : (
                          <span className="text-on-surface-muted">System</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-on-surface">
                        {row.action}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-on-surface-muted">
                        {row.entityType}
                        {row.entityId ? ` (${row.entityId.slice(0, 8)}…)` : ""}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-on-surface-muted">
                        {row.hotelName ?? "Global"}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-on-surface-muted">
                      {hasActiveFilters
                        ? "No audit log entries match the selected filters."
                        : "No audit log entries recorded yet."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            page={safePage}
            pageSize={pageSize}
            totalItems={filteredRows.length}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
            itemLabel="logs"
          />
        </section>
      </div>
    </main>
  );
}
