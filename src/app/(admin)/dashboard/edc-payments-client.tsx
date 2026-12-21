"use client";

import { useMemo, useState } from "react";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";

export type EdcPaymentRow = {
  id: string;
  hotelId?: string;
  hotel: string;
  reference: string;
  method: string;
  category?: "online" | "offline";
  amount: string;
  status: string;
};

type HotelOption = {
  id: string;
  name: string;
};

export function EdcPaymentsClient({
  rows,
  hotels = [],
}: {
  rows: EdcPaymentRow[];
  hotels?: HotelOption[];
}) {
  const [search, setSearch] = useState("");
  const [hotelFilter, setHotelFilter] = useState(
    () => pickDefaultVConventionHotelId(hotels) || "all",
  );
  const [methodFilter, setMethodFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (hotelFilter !== "all" && row.hotelId !== hotelFilter) return false;
      if (methodFilter !== "all") {
        const m = row.method.toLowerCase();
        if (methodFilter === "upi" && !m.includes("upi")) return false;
        if (methodFilter === "card" && !m.includes("card") && !m.includes("edc")) return false;
      }
      if (categoryFilter !== "all" && (row.category ?? "online") !== categoryFilter) return false;
      if (statusFilter !== "all" && row.status.toLowerCase() !== statusFilter) return false;
      if (q) {
        const haystack = `${row.hotel} ${row.reference} ${row.method} ${row.status}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [categoryFilter, hotelFilter, methodFilter, rows, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(
    () => filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredRows, pageSize, safePage],
  );

  return (
    <section className="overflow-hidden rounded-card border border-border bg-surface-card">
      <div className="flex flex-col gap-gutter-md border-b border-border p-gutter-lg lg:flex-row lg:items-center lg:justify-between">
        <label className="relative block w-full lg:max-w-80">
          <span className="sr-only">Search EDC payments</span>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="pointer-events-none absolute left-gutter-md top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-muted"
          >
            <circle cx="10.8" cy="10.8" r="6.8" />
            <path d="m16 16 4.2 4.2" />
          </svg>
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search RRN, booking, or hotel"
            className="h-10 w-full rounded-control border border-border bg-surface-card pl-10 pr-gutter-md text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </label>
        <div className="flex flex-wrap items-center gap-gutter-md">
          <Select
            aria-label="Filter by Organisation"
            value={hotelFilter}
            onChange={(e) => {
              setHotelFilter(e.target.value);
              setPage(1);
            }}
            wrapperClassName="relative min-w-52"
            className="h-10 w-full cursor-pointer pl-gutter-md pr-9"
            iconClassName="w-4 h-4 right-3"
          >
            <option value="all">All Organisations</option>
            {hotels.map((hotel) => (
              <option key={hotel.id} value={hotel.id}>
                {displayHotelName(hotel.name)}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter by Payment Method"
            value={methodFilter}
            onChange={(e) => {
              setMethodFilter(e.target.value);
              setPage(1);
            }}
            wrapperClassName="relative min-w-40"
            className="h-10 w-full cursor-pointer pl-gutter-md pr-9"
            iconClassName="w-4 h-4 right-3"
          >
            <option value="all">All Methods</option>
            <option value="upi">UPI</option>
            <option value="card">Card / EDC</option>
          </Select>
          <Select
            aria-label="Filter by Category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            wrapperClassName="relative min-w-36"
            className="h-10 w-full cursor-pointer pl-gutter-md pr-9"
            iconClassName="w-4 h-4 right-3"
          >
            <option value="all">All Categories</option>
            <option value="online">Online</option>
            <option value="offline">Offline</option>
          </Select>
          <Select
            aria-label="Filter by Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            wrapperClassName="relative min-w-36"
            className="h-10 w-full cursor-pointer pl-gutter-md pr-9"
            iconClassName="w-4 h-4 right-3"
          >
            <option value="all">All Statuses</option>
            <option value="captured">Captured</option>
            <option value="partial">Partial</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
            <option value="refunded">Refunded</option>
          </Select>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] border-collapse text-left">
          <thead className="border-b border-border bg-surface">
            <tr>
              {["Hotel", "RRN / Booking Reference", "Category", "Payment Method", "Amount", "Status"].map(
                (column) => (
                  <th
                    key={column}
                    scope="col"
                    className={`whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface-muted ${
                      column === "Amount" ? "text-right" : ""
                    }`}
                  >
                    {column}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {paginatedRows.length > 0 ? (
              paginatedRows.map((transaction) => (
                <tr key={transaction.id} className="hover:bg-surface">
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface">
                    {transaction.hotel}
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface-muted">
                    {transaction.reference}
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md">
                    <span
                      className={`inline-flex rounded-full px-gutter-md py-gutter-xs font-supporting text-supporting-sm ${
                        (transaction.category ?? "online") === "offline"
                          ? "bg-warning-container text-on-warning-container"
                          : "bg-info-container text-on-info-container"
                      }`}
                    >
                      {(transaction.category ?? "online") === "offline" ? "Offline" : "Online"}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-body text-body-md text-on-surface">
                    {transaction.method}
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md text-right font-label text-label-md text-on-surface">
                    {transaction.amount}
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md">
                    <span
                      className={`inline-flex rounded-full px-gutter-md py-gutter-xs font-supporting text-supporting-sm ${
                        transaction.status === "Captured"
                          ? "bg-success-container text-on-success-container"
                          : transaction.status === "Failed" || transaction.status === "Cancelled"
                            ? "bg-error-container text-on-error-container"
                            : "bg-warning-container text-on-warning-container"
                      }`}
                    >
                      {transaction.status}
                    </span>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6} className="px-gutter-lg py-8 text-center text-sm text-on-surface-muted">
                  No electronic or EDC transactions recorded yet.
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
        itemLabel="transactions"
      />
    </section>
  );
}
