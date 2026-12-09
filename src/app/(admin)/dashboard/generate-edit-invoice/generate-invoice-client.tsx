"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

export type InvoiceBookingOption = {
  id: string;
  bookingCode: string;
  guestName: string;
  roomNumber: string;
  roomTariff: number;
  gstAmount: number;
  totalPayable: number;
  miscChargesTotal: number;
  miscChargesCount: number;
};

const controlClass =
  "h-10 rounded-control border border-border bg-surface-card px-gutter-md text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";
const buttonClass =
  "inline-flex h-10 items-center justify-center rounded-control bg-primary px-gutter-lg font-label text-label-md text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30";
const secondaryButtonClass =
  "inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface-card px-gutter-lg font-label text-label-md text-on-surface hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30";

export function GenerateInvoiceClient({
  bookings,
}: {
  bookings: InvoiceBookingOption[];
}) {
  const [selectedBookingId, setSelectedBookingId] = useState(bookings[0]?.id ?? "");
  const [gstSlab, setGstSlab] = useState<"12%" | "5%" | "18%">("12%");

  const selectedBooking = useMemo(
    () => bookings.find((b) => b.id === selectedBookingId) ?? null,
    [bookings, selectedBookingId],
  );

  const gstPercent = Number.parseInt(gstSlab, 10) || 12;
  const taxableAmount = selectedBooking
    ? Math.round(selectedBooking.roomTariff)
    : 30000;
  const miscTotal = selectedBooking ? selectedBooking.miscChargesTotal : 0;
  const grandTotal = selectedBooking
    ? Math.round(taxableAmount + (taxableAmount * gstPercent) / 100 + miscTotal)
    : 33600;

  return (
    <main className="flex-1 p-gutter-xl">
      <div className="mx-auto flex max-w-screen-2xl flex-col gap-gutter-xl">
        <header className="flex flex-col gap-gutter-lg sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-title text-page-title text-on-surface">Generate / Edit Invoice</h1>
            <p className="max-w-3xl font-body text-body-md text-on-surface-muted">
              Prepare a tax invoice for a guest or corporate booking.
            </p>
          </div>
        </header>
        <section className="flex flex-col gap-gutter-xl rounded-card border border-border bg-surface-card p-gutter-xl">
          <fieldset className="flex flex-col gap-gutter-lg">
            <legend className="mb-gutter-sm font-section text-section-heading text-on-surface">
              Tax invoice &amp; billing entity
            </legend>
            <div className="grid gap-gutter-lg md:grid-cols-2">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Booking</span>
                <select
                  className={controlClass}
                  value={selectedBookingId}
                  onChange={(e) => setSelectedBookingId(e.target.value)}
                >
                  {bookings.length > 0 ? (
                    bookings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bookingCode} — {b.guestName} · Room {b.roomNumber}
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="">VC-2026-4112 — Srinivas Rao · Suite</option>
                      <option value="fallback-2">VC-2026-4108 — Kavya Reddy</option>
                    </>
                  )}
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Invoice number</span>
                <input className={controlClass} type="text" defaultValue="INV-VC-2026-0892" />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Billing type</span>
                <select className={controlClass} defaultValue="Guest">
                  <option value="Guest">Guest</option>
                  <option value="Corporate">Corporate</option>
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Guest / corporate GSTIN
                </span>
                <input className={controlClass} type="text" defaultValue="" />
                <span className="font-supporting text-supporting-sm text-on-surface-muted">
                  Optional for guest invoices.
                </span>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Taxable amount (₹)
                </span>
                <input
                  key={`tax-${selectedBookingId}`}
                  className={controlClass}
                  type="number"
                  defaultValue={String(taxableAmount)}
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">GST slab</span>
                <select
                  className={controlClass}
                  value={gstSlab}
                  onChange={(e) => setGstSlab(e.target.value as "12%" | "5%" | "18%")}
                >
                  <option value="12%">12%</option>
                  <option value="5%">5%</option>
                  <option value="18%">18%</option>
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Grand total (₹)</span>
                <input
                  key={`grand-${selectedBookingId}-${gstSlab}`}
                  className={controlClass}
                  type="number"
                  defaultValue={String(grandTotal)}
                />
                {selectedBooking && selectedBooking.miscChargesCount > 0 ? (
                  <span className="font-supporting text-supporting-sm text-on-surface-muted">
                    Includes ₹{miscTotal.toLocaleString("en-IN")} across{" "}
                    {selectedBooking.miscChargesCount} posted/unpaid miscellaneous charge
                    {selectedBooking.miscChargesCount === 1 ? "" : "s"}.
                  </span>
                ) : null}
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Invoice notes</span>
                <input
                  className={controlClass}
                  type="text"
                  defaultValue="Thank you for staying with us."
                />
              </label>
            </div>
          </fieldset>

          <div className="flex justify-end gap-gutter-md">
            <Link href="/dashboard/invoices" className={secondaryButtonClass}>
              Cancel
            </Link>
            <button type="button" className={buttonClass}>
              Save and generate invoice
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
