"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { PaymentReceiptButton } from "./payment-receipt-button";

const REFUND_STORAGE_KEY = "vconvention-payment-refunded-transactions";
const REFUND_STORAGE_CHANGE_EVENT = "vconvention-payment-refund-change";

type PaymentTransaction = {
  id: string;
  booking: string;
  guest: string;
  room: string;
  date: string;
  method: string;
  amount: string;
  status: string;
  reference: string;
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
}: {
  transactions: PaymentTransaction[];
}) {
  const refundStorage = useSyncExternalStore(
    subscribeToRefundStorage,
    getRefundStorageSnapshot,
    () => SERVER_REFUND_SNAPSHOT,
  );
  const [refundTarget, setRefundTarget] = useState<PaymentTransaction | null>(null);
  const [refundNotice, setRefundNotice] = useState("");
  const [refundWriteError, setRefundWriteError] = useState("");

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
            {initialTransactions.map((initialTransaction) => {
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
                      <Link
                        href="/dashboard/record-payment?mode=edit"
                        className="inline-flex h-9 w-24 shrink-0 items-center justify-center rounded-control border border-border bg-surface-card px-0 font-label text-label-md text-on-surface hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                        aria-label={`Edit ${transaction.id}`}
                      >
                        Edit
                      </Link>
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
                      <button
                        type="button"
                        disabled={
                          isRefunded || !refundStorage.loaded || Boolean(refundStorage.error)
                        }
                        className="inline-flex h-9 w-24 shrink-0 items-center justify-center rounded-control border border-border bg-surface-card px-0 font-label text-label-md text-error hover:bg-error-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error/30 disabled:cursor-not-allowed disabled:opacity-60"
                        aria-label={`${isRefunded ? "Refunded" : "Refund"} ${transaction.id}`}
                        onClick={() => {
                          setRefundNotice("");
                          setRefundWriteError("");
                          setRefundTarget(transaction);
                        }}
                      >
                        {isRefunded ? "Refunded" : "Refund"}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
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
              <button
                type="button"
                className="inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface-card px-gutter-lg font-label text-label-md text-on-surface hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                onClick={() => setRefundTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="inline-flex h-10 items-center justify-center rounded-control bg-error px-gutter-lg font-label text-label-md text-on-primary hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error/30"
                onClick={confirmRefund}
              >
                Confirm Refund
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
