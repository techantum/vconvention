"use client";

import { useEffect, useState } from "react";

export type PaymentReceiptData = {
  transactionId: string;
  booking: string;
  guest: string;
  room: string;
  date: string;
  method: string;
  amount: string;
  status: string;
  reference: string;
};

export function PaymentReceiptButton({ receipt }: { receipt: PaymentReceiptData }) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  return (
    <>
      <button
        type="button"
        className="inline-flex h-9 w-24 shrink-0 items-center justify-center rounded-control border border-border bg-surface-card px-0 font-label text-label-md text-on-surface hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        aria-label={`View receipt for ${receipt.transactionId}`}
        onClick={() => setIsOpen(true)}
      >
        Receipt
      </button>
      {isOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={`payment-receipt-title-${receipt.transactionId}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-4"
        >
          <section className="w-full max-w-xl rounded-card border border-border bg-surface-card p-gutter-xl shadow-xl">
            <header className="flex items-start justify-between gap-gutter-md border-b border-border pb-gutter-lg">
              <div>
                <p className="font-label text-label-md text-primary">V Convention</p>
                <h2
                  id={`payment-receipt-title-${receipt.transactionId}`}
                  className="mt-gutter-xs font-section text-section-heading text-on-surface"
                >
                  Payment Receipt
                </h2>
                <p className="mt-gutter-xs font-supporting text-supporting-sm text-on-surface-muted">
                  Sample receipt · {`RCT-${receipt.transactionId}`}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close receipt"
                onClick={() => setIsOpen(false)}
                className="rounded-control px-gutter-sm py-gutter-xs font-body text-body-md text-on-surface-muted hover:bg-surface-muted"
              >
                Close
              </button>
            </header>

            <div className="flex items-center justify-between gap-gutter-md border-b border-border py-gutter-lg">
              <div>
                <p className="font-supporting text-supporting-sm text-on-surface-muted">
                  Amount received
                </p>
                <p className="mt-gutter-xs font-kpi text-kpi-value text-on-surface">
                  {receipt.amount}
                </p>
              </div>
              <span className="rounded-full bg-success-container px-gutter-md py-gutter-xs font-supporting text-supporting-sm text-on-success-container">
                {receipt.status}
              </span>
            </div>

            <dl className="grid gap-x-gutter-lg gap-y-gutter-md py-gutter-lg sm:grid-cols-2">
              <ReceiptDetail label="Guest" value={receipt.guest} />
              <ReceiptDetail label="Booking" value={receipt.booking} />
              <ReceiptDetail label="Room" value={receipt.room} />
              <ReceiptDetail label="Payment date" value={receipt.date} />
              <ReceiptDetail label="Payment method" value={receipt.method} />
              <ReceiptDetail label="Transaction ID" value={receipt.transactionId} />
              <ReceiptDetail label="Reference" value={receipt.reference} />
            </dl>

            <p className="border-t border-border pt-gutter-md font-supporting text-supporting-sm text-on-surface-muted">
              Dummy receipt for preview only. This is not a tax invoice or proof of a real payment.
            </p>
          </section>
        </div>
      ) : null}
    </>
  );
}

function ReceiptDetail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-supporting text-supporting-sm text-on-surface-muted">{label}</dt>
      <dd className="mt-gutter-xs break-words font-body text-body-md text-on-surface">{value}</dd>
    </div>
  );
}
