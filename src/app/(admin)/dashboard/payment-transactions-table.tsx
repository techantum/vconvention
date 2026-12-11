"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";
import { PaymentReceiptButton } from "./payment-receipt-button";

const REFUND_STORAGE_KEY = "vconvention-payment-refunded-transactions";
const REFUND_STORAGE_CHANGE_EVENT = "vconvention-payment-refund-change";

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

type RefundStorageSnapshot = {
  refundedTransactionIds: readonly string[];
  error: string | null;
  loaded: boolean;
};

const SERVER_REFUND_SNAPSHOT: RefundStorageSnapshot = {
  refundedTransactionIds: [],
  error: null,
  loaded: false,
};

let lastStoredValue: string | null | undefined;
let cachedRefundSnapshot: RefundStorageSnapshot | null = null;
let refundStorageUnavailable = false;

function getRefundStorageSnapshot(): RefundStorageSnapshot {
  if (refundStorageUnavailable && cachedRefundSnapshot) {
    return cachedRefundSnapshot;
  }

  try {
    const storedValue = window.localStorage.getItem(REFUND_STORAGE_KEY);
    if (storedValue === lastStoredValue && cachedRefundSnapshot) {
      return cachedRefundSnapshot;
    }

    lastStoredValue = storedValue;
    if (storedValue === null) {
      cachedRefundSnapshot = {
        refundedTransactionIds: [],
        error: null,
        loaded: true,
      };
      return cachedRefundSnapshot;
    }

    const parsed: unknown = JSON.parse(storedValue);
    if (!Array.isArray(parsed) || !parsed.every((id) => typeof id === "string")) {
      cachedRefundSnapshot = {
        refundedTransactionIds: [],
        error: "Saved refund status is invalid. Refund actions are disabled.",
        loaded: true,
      };
      return cachedRefundSnapshot;
    }

    cachedRefundSnapshot = {
      refundedTransactionIds: parsed,
      error: null,
      loaded: true,
    };
    return cachedRefundSnapshot;
  } catch {
    refundStorageUnavailable = true;
    cachedRefundSnapshot = {
      refundedTransactionIds: [],
      error:
        "Saved refund status could not be loaded from this browser. Refund actions are disabled.",
      loaded: true,
    };
    return cachedRefundSnapshot;
  }
}

function subscribeToRefundStorage(callback: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  window.addEventListener("storage", callback);
  window.addEventListener(REFUND_STORAGE_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(REFUND_STORAGE_CHANGE_EVENT, callback);
  };
}

function saveRefundedTransaction(transactionId: string) {
  const currentSnapshot = getRefundStorageSnapshot();
  if (currentSnapshot.error) {
    throw new Error(currentSnapshot.error);
  }

  const refundedTransactionIds = new Set(currentSnapshot.refundedTransactionIds);
  refundedTransactionIds.add(transactionId);
  const storedValue = JSON.stringify([...refundedTransactionIds]);
  window.localStorage.setItem(REFUND_STORAGE_KEY, storedValue);
  lastStoredValue = storedValue;
  cachedRefundSnapshot = {
    refundedTransactionIds: [...refundedTransactionIds],
    error: null,
    loaded: true,
  };
  window.dispatchEvent(new Event(REFUND_STORAGE_CHANGE_EVENT));
}

export function PaymentTransactionsTable({
  transactions: initialTransactions,
  hotels = [],
}: {
  transactions: PaymentTransaction[];
  hotels?: HotelOption[];
}) {
  const refundStorage = useSyncExternalStore(
    subscribeToRefundStorage,
    getRefundStorageSnapshot,
    () => SERVER_REFUND_SNAPSHOT,
  );
  const [search, setSearch] = useState("");
  const [hotelFilter, setHotelFilter] = useState(
    () => pickDefaultVConventionHotelId(hotels) || "all",
  );
  const [methodFilter, setMethodFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [refundTarget, setRefundTarget] = useState<PaymentTransaction | null>(null);
  const [refundNotice, setRefundNotice] = useState("");
  const [refundWriteError, setRefundWriteError] = useState("");

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialTransactions.filter((t) => {
      if (hotelFilter !== "all" && t.hotelId !== hotelFilter) return false;
      if (methodFilter !== "all") {
        const m = t.method.toLowerCase();
        if (methodFilter === "upi" && !m.includes("upi")) return false;
        if (methodFilter === "edc" && !m.includes("edc") && !m.includes("card")) return false;
        if (methodFilter === "cash" && !m.includes("cash")) return false;
      }
      const effectiveStatus = (
        t.status === "Refunded" || refundStorage.refundedTransactionIds.includes(t.id)
          ? "refunded"
          : t.status
      ).toLowerCase();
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
    refundStorage.refundedTransactionIds,
    search,
    statusFilter,
  ]);

  useEffect(() => {
    if (!refundTarget) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setRefundTarget(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [refundTarget]);

  function confirmRefund() {
    if (!refundTarget) {
      return;
    }

    try {
      saveRefundedTransaction(refundTarget.id);
    } catch {
      setRefundWriteError(
        "Refund status could not be saved in this browser. No preview changes were made.",
      );
      return;
    }

    setRefundWriteError("");
    setRefundNotice(
      `${refundTarget.id} was marked as refunded and saved in this browser. No payment provider was contacted.`,
    );
    setRefundTarget(null);
  }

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
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <div className="flex flex-wrap gap-gutter-md">
          <Select
            aria-label="Filter by Organisation"
            value={hotelFilter}
            onChange={(e) => setHotelFilter(e.target.value)}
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
            onChange={(e) => setMethodFilter(e.target.value)}
            wrapperClassName="relative min-w-48"
            className="h-12 w-full cursor-pointer pl-gutter-md pr-9"
            iconClassName="w-4 h-4 right-3"
          >
            <option value="all">All Payment Modes</option>
            <option value="upi">UPI</option>
            <option value="edc">Card/EDC</option>
            <option value="cash">Cash</option>
          </Select>
          <Select
            aria-label="Transaction status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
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
      {refundStorage.error || refundWriteError ? (
        <p
          role="alert"
          className="border-b border-error/30 bg-error-container px-gutter-lg py-gutter-md font-supporting text-supporting-sm text-on-error-container"
        >
          {refundStorage.error ?? refundWriteError}
        </p>
      ) : null}
      {refundNotice ? (
        <p
          role="status"
          className="border-b border-border bg-success-container px-gutter-lg py-gutter-md font-supporting text-supporting-sm text-on-success-container"
        >
          {refundNotice}
        </p>
      ) : null}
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
            {filteredTransactions.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-gutter-lg py-8 text-center text-sm text-on-surface-muted">
                  No payment transactions found.
                </td>
              </tr>
            ) : (
              filteredTransactions.map((initialTransaction) => {
              const isRefunded =
                initialTransaction.status === "Refunded" ||
                refundStorage.refundedTransactionIds.includes(initialTransaction.id);
              const transaction = isRefunded
                ? { ...initialTransaction, status: "Refunded" }
                : initialTransaction;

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
                        href="/dashboard/record-payment?mode=edit"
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
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={
                          isRefunded || !refundStorage.loaded || Boolean(refundStorage.error)
                        }
                        className="h-9 w-24 px-0 font-label text-label-md text-error hover:bg-error-container hover:text-error"
                        aria-label={`${isRefunded ? "Refunded" : "Refund"} ${transaction.id}`}
                        onClick={() => {
                          setRefundNotice("");
                          setRefundWriteError("");
                          setRefundTarget(transaction);
                        }}
                      >
                        {isRefunded ? "Refunded" : "Refund"}
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            }))}
          </tbody>
        </table>
      </div>

      {refundTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="refund-confirmation-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setRefundTarget(null);
            }
          }}
        >
          <section className="w-full max-w-md rounded-card border border-border bg-surface-card p-gutter-xl shadow-xl">
            <h2
              id="refund-confirmation-title"
              className="font-section text-section-heading text-on-surface"
            >
              Confirm refund
            </h2>
            <p className="mt-gutter-md font-body text-body-md text-on-surface-muted">
              Refund the full amount of {refundTarget.amount} for transaction {refundTarget.id}?
            </p>
            <p className="mt-gutter-sm font-supporting text-supporting-sm text-on-surface-muted">
              This sample refund will be saved in this browser only. No payment provider will be
              contacted.
            </p>
            {refundStorage.error || refundWriteError ? (
              <p
                role="alert"
                className="mt-gutter-md font-supporting text-supporting-sm text-error"
              >
                {refundStorage.error ?? refundWriteError}
              </p>
            ) : null}
            <div className="mt-gutter-xl flex justify-end gap-gutter-md">
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => setRefundTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                size="md"
                onClick={confirmRefund}
              >
                Confirm Refund
              </Button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
