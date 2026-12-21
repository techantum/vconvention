"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";
import { PaymentReceiptButton } from "./payment-receipt-button";

type PaymentTransaction = {
  id: string;
  hotelId?: string;
  booking: string;
  guest: string;
  room: string;
  date: string;
  method: string;
  amount: string;
  status: string;
  reference: string;
};

type HotelOption = {
  id: string;
  name: string;
};

export function PaymentTransactionsTable({
  transactions: initialTransactions,
  hotels = [],
}: {
  transactions: PaymentTransaction[];
  hotels?: HotelOption[];
}) {
  const [search, setSearch] = useState("");
  const [hotelFilter, setHotelFilter] = useState(
    () => pickDefaultVConventionHotelId(hotels) || "all",
  );
  const [methodFilter, setMethodFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialTransactions.filter((t) => {
      if (hotelFilter !== "all" && t.hotelId !== hotelFilter) return false;
      if (methodFilter !== "all") {
        const m = t.method.toLowerCase();
        if (methodFilter === "upi" && !m.includes("upi")) return false;
        if (methodFilter === "edc" && !m.includes("edc") && !m.includes("card")) return false;
        if (methodFilter === "cash" && !m.includes("cash")) return false;
        if (methodFilter === "ota" && !m.includes("ota")) return false;
      }
      const effectiveStatus = t.status.toLowerCase();
      if (statusFilter !== "all" && effectiveStatus !== statusFilter) return false;
      if (q) {
        const haystack = `${t.id} ${t.booking} ${t.guest} ${t.room} ${t.reference}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    hotelFilter,
    initialTransactions,
    methodFilter,
    search,
    statusFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredTransactions.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedTransactions = useMemo(
    () => filteredTransactions.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredTransactions, pageSize, safePage],
  );

  return (
    <>
      <div className="flex flex-col gap-gutter-md border-b border-border p-gutter-lg lg:flex-row lg:items-center lg:justify-between">
        <label className="relative block w-full lg:max-w-80">
          <span className="sr-only">Search transactions</span>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="pointer-events-none absolute left-gutter-md top-1/2 h-5 w-5 -translate-y-1/2 text-on-surface-muted"
          >
            <circle cx="10.8" cy="10.8" r="6.8" />
            <path d="m16 16 4.2 4.2" />
          </svg>
          <input
            className="h-12 w-full rounded-control border border-border bg-surface-card pl-11 pr-gutter-md text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            placeholder="Search Txn ID, booking, or guest"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <div className="flex flex-wrap gap-gutter-md">
          <Select
            aria-label="Filter by Organisation"
            value={hotelFilter}
            onChange={(e) => {
              setHotelFilter(e.target.value);
              setPage(1);
            }}
            wrapperClassName="relative min-w-48"
            className="h-12 w-full cursor-pointer pl-gutter-md pr-9"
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
            aria-label="Payment mode"
            value={methodFilter}
            onChange={(e) => {
              setMethodFilter(e.target.value);
              setPage(1);
            }}
            wrapperClassName="relative min-w-48"
            className="h-12 w-full cursor-pointer pl-gutter-md pr-9"
            iconClassName="w-4 h-4 right-3"
          >
            <option value="all">All Payment Modes</option>
            <option value="upi">UPI</option>
            <option value="edc">Card/EDC</option>
            <option value="cash">Cash</option>
            <option value="ota">OTA</option>
          </Select>
          <Select
            aria-label="Transaction status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            wrapperClassName="relative min-w-40"
            className="h-12 w-full cursor-pointer pl-gutter-md pr-9"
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
        <table className="w-full min-w-[980px] border-collapse text-left">
          <thead className="border-b border-border bg-surface">
            <tr>
              {["Txn ID", "Booking & Guest", "Method", "Amount", "Status", "Action"].map(
                (column) => (
                  <th
                    key={column}
                    scope="col"
                    className={`whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-on-surface-muted ${
                      column === "Action" ? "text-center" : ""
                    }`}
                  >
                    {column}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {paginatedTransactions.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-gutter-lg py-8 text-center text-sm text-on-surface-muted">
                  No payment transactions found.
                </td>
              </tr>
            ) : (
              paginatedTransactions.map((transaction) => {
              const isRefunded = transaction.status === "Refunded";

              return (
                <tr key={transaction.id} className="hover:bg-surface">
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md font-label text-label-md text-primary">
                    {transaction.id}
                  </td>
                  <td className="px-gutter-lg py-gutter-md">
                    <p className="whitespace-nowrap font-label text-label-md text-on-surface">
                      {transaction.booking} <span aria-hidden="true">•</span> {transaction.guest}
                    </p>
                    <p className="whitespace-nowrap font-supporting text-supporting-sm text-on-surface-muted">
                      {transaction.room} <span aria-hidden="true">•</span> {transaction.date}
                    </p>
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
                        isRefunded
                          ? "bg-warning-container text-on-warning-container"
                          : "bg-success-container text-on-success-container"
                      }`}
                    >
                      {transaction.status}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-gutter-lg py-gutter-md text-center">
                    <div className="flex items-center justify-center gap-gutter-sm">
                      <Button
                        href={`/dashboard/record-payment?mode=edit&id=${encodeURIComponent(transaction.id)}`}
                        variant="secondary"
                        size="sm"
                        className="h-9 w-24 px-0 font-label text-label-md"
                        aria-label={`Edit ${transaction.id}`}
                      >
                        Edit
                      </Button>
                      <PaymentReceiptButton
                        receipt={{
                          transactionId: transaction.id,
                          booking: transaction.booking,
                          guest: transaction.guest,
                          room: transaction.room,
                          date: transaction.date,
                          method: transaction.method,
                          amount: transaction.amount,
                          status: transaction.status,
                          reference: transaction.reference,
                        }}
                      />
                    </div>
                  </td>
                </tr>
              );
            }))}
          </tbody>
        </table>
      </div>
      <Pagination
        page={safePage}
        pageSize={pageSize}
        totalItems={filteredTransactions.length}
        onPageChange={setPage}
        onPageSizeChange={(nextSize) => {
          setPageSize(nextSize);
          setPage(1);
        }}
        itemLabel="transactions"
      />
    </>
  );
}
