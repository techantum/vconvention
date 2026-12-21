"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { PaymentCategoryFields } from "@/components/ui/payment-category-fields";
import { type PaymentCategory } from "@/lib/payments/payment-tax";
import type { BillableBookingDto } from "@/server/services/invoice-service";

function getTodayIstIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function formatDisplayDate(iso: string): string {
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

const controlClass =
  "h-10 w-full rounded-control border border-border bg-surface-card px-gutter-md text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

function formatInr(amount: number) {
  return inr.format(Number.isFinite(amount) ? amount : 0);
}

export function GenerateInvoiceClient({
  bookings,
  defaultFooter,
  termsAndConditions,
}: {
  bookings: BillableBookingDto[];
  defaultFooter: string;
  termsAndConditions: string;
}) {
  const router = useRouter();
  const [selectedBookingId, setSelectedBookingId] = useState(bookings[0]?.id ?? "");
  const invoiceDate = getTodayIstIso();
  const [guestAddress, setGuestAddress] = useState("");
  const [guestGstin, setGuestGstin] = useState("");
  const [discountAmount, setDiscountAmount] = useState("0");
  const [paymentCategory, setPaymentCategory] = useState<PaymentCategory>("online");
  const [gstApplicable, setGstApplicable] = useState(true);
  const [taxExemptionReason, setTaxExemptionReason] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState<"draft" | "issued" | null>(null);
  const [error, setError] = useState("");

  const selected = useMemo(
    () => bookings.find((b) => b.id === selectedBookingId) ?? bookings[0] ?? null,
    [bookings, selectedBookingId],
  );

  const parsedDiscount = Math.max(0, Number(discountAmount) || 0);
  const roomCharges = selected?.originalRoomCharges ?? 0;
  const extensionCharges = selected?.extensionCharges ?? 0;
  const miscCharges = selected?.miscCharges ?? 0;
  const gstAmount = gstApplicable ? (selected?.gstAmount ?? 0) : 0;
  const gstRate = gstApplicable ? (selected?.gstRate ?? 0) : 0;
  const cgst = Math.round((gstAmount / 2) * 100) / 100;
  const sgst = Math.round((gstAmount - cgst) * 100) / 100;
  const subtotal = Math.max(0, roomCharges + extensionCharges + miscCharges - parsedDiscount);
  const grandTotal = Math.round((subtotal + gstAmount) * 100) / 100;
  const paidAmount = selected?.paidAmount ?? 0;
  const balanceDue = Math.max(0, Math.round((grandTotal - paidAmount) * 100) / 100);

  async function handleCreate(status: "draft" | "issued") {
    if (!selected) return;
    setError("");
    setSubmitting(status);
    try {
      const response = await fetch("/api/invoices", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          hotelId: selected.hotelId,
          walkInId: selected.walkInId,
          allocationId: selected.allocationId,
          bookingCode: selected.bookingCode,
          invoiceDate,
          status,
          guestName: selected.guestName,
          guestPhone: selected.guestPhone,
          guestEmail: selected.guestEmail,
          guestAddress: guestAddress.trim(),
          guestGstin: guestGstin.trim(),
          guestIdProof: selected.guestIdProof,
          roomSummary: selected.roomSummary,
          checkInDate: selected.checkInDate,
          checkOutDate: selected.checkOutDate,
          nights: selected.nights,
          source: selected.source,
          paymentCollectionType: selected.paymentCollectionType,
          paymentCategory,
          gstApplicable,
          taxExemptionReason: gstApplicable ? "" : taxExemptionReason.trim(),
          documentType: gstApplicable ? "tax_invoice" : "bill_of_supply",
          paymentMethod: selected.paymentMethod,
          roomCharges,
          extensionCharges,
          miscCharges,
          discountAmount: parsedDiscount,
          gstRate,
          gstAmount,
          paidAmount,
          lineItems: selected.lineItems,
          notes: notes.trim(),
          footerText: defaultFooter,
          termsAndConditions,
        }),
      });
      const body = (await response.json()) as {
        ok?: boolean;
        error?: { message?: string };
      };
      if (!response.ok || !body.ok) {
        setError(body.error?.message ?? "Failed to create invoice.");
        return;
      }
      router.push("/dashboard/invoices");
      router.refresh();
    } catch {
      setError("Network error while creating invoice.");
    } finally {
      setSubmitting(null);
    }
  }

  if (bookings.length === 0) {
    return (
      <section className="rounded-card border border-border bg-surface-card p-gutter-xl text-center">
        <p className="font-body text-body-md text-on-surface-muted">
          No eligible bookings found to generate an invoice.
        </p>
        <div className="mt-gutter-md">
          <Button href="/dashboard/invoices" variant="secondary" size="md">
            Back to Invoices
          </Button>
        </div>
      </section>
    );
  }

  return (
    <div className="grid gap-gutter-xl lg:grid-cols-3">
      <section className="flex flex-col gap-gutter-lg rounded-card border border-border bg-surface-card p-gutter-xl lg:col-span-2">
        {error ? (
          <div
            role="alert"
            className="rounded-control border border-error/30 bg-error-container/40 px-gutter-md py-gutter-sm font-supporting text-supporting-sm text-error"
          >
            {error}
          </div>
        ) : null}

        <div className="grid gap-gutter-md md:grid-cols-2">
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface md:col-span-2">
            Select Booking
            <Select
              aria-label="Select booking"
              value={selected?.id ?? ""}
              onChange={(e) => setSelectedBookingId(e.target.value)}
              wrapperClassName="relative w-full"
              className="h-10 w-full cursor-pointer pl-gutter-md pr-9"
              iconClassName="w-4 h-4 right-3"
            >
              {bookings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.bookingCode} — {b.guestName} ({b.hotelName} · {b.roomSummary} · {b.checkInDate} to {b.checkOutDate})
                </option>
              ))}
            </Select>
          </label>

          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Invoice Date
            <input
              type="text"
              value={formatDisplayDate(invoiceDate)}
              readOnly
              className={`${controlClass} cursor-not-allowed bg-surface text-on-surface-muted`}
            />
          </label>

          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Discount (INR)
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={discountAmount}
              onChange={(e) => setDiscountAmount(e.target.value)}
              className={`${controlClass} [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
            />
          </label>

          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Guest / Corporate GSTIN (optional)
            <input
              type="text"
              value={guestGstin}
              onChange={(e) => setGuestGstin(e.target.value)}
              placeholder="e.g. 29AABCU9603R1ZM"
              className={controlClass}
            />
          </label>

          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Guest Billing Address (optional)
            <input
              type="text"
              value={guestAddress}
              onChange={(e) => setGuestAddress(e.target.value)}
              placeholder="Street, City, State"
              className={controlClass}
            />
          </label>

          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface md:col-span-2">
            Invoice Notes (optional)
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Additional billing remarks"
              className={controlClass}
            />
          </label>
        </div>

        {selected ? (
          <div className="rounded-control border border-border bg-surface p-gutter-md">
            <h2 className="font-label text-label-md text-on-surface">
              Itemized Charges ({selected.hotelName})
            </h2>
            <div className="mt-gutter-sm overflow-x-auto">
              <table className="w-full border-collapse text-left text-body-sm">
                <thead className="border-b border-border text-on-surface-muted">
                  <tr>
                    <th className="py-2 pr-3 font-label">Description</th>
                    <th className="py-2 pr-3 font-label">Qty</th>
                    <th className="py-2 pr-3 text-right font-label">Rate</th>
                    <th className="py-2 text-right font-label">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {selected.lineItems.map((item, idx) => (
                    <tr key={`${item.category}-${idx}`}>
                      <td className="py-2 pr-3 text-on-surface">{item.description}</td>
                      <td className="py-2 pr-3 text-on-surface-muted">{item.quantity}</td>
                      <td className="py-2 pr-3 text-right text-on-surface-muted">
                        {formatInr(item.unitRate)}
                      </td>
                      <td className="py-2 text-right font-label text-on-surface">
                        {formatInr(item.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </section>

      <aside className="flex flex-col gap-gutter-md rounded-card border border-border bg-surface-card p-gutter-xl">
        <h2 className="font-section text-section-heading text-on-surface">Invoice Summary</h2>
        {selected ? (
          <div className="flex flex-col gap-gutter-xs text-body-sm">
            <div className="flex justify-between">
              <span className="text-on-surface-muted">Hotel</span>
              <span className="font-label text-on-surface">{selected.hotelName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-muted">Hotel GSTIN</span>
              <span className="font-label text-on-surface">{selected.hotelGstin || "—"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-muted">Guest</span>
              <span className="font-label text-on-surface">{selected.guestName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-muted">Collection</span>
              <span className="font-label text-on-surface">
                {selected.paymentCollectionType === "ota_prepaid"
                  ? "OTA Prepaid (External)"
                  : selected.paymentCollectionType === "pay_at_hotel"
                    ? "Pay at Hotel (OTA)"
                    : "Hotel Collected"}
              </span>
            </div>
            <hr className="my-gutter-xs border-border" />
            <PaymentCategoryFields
              idPrefix="invoice"
              compact
              paymentCategory={paymentCategory}
              gstApplicable={gstApplicable}
              taxExemptionReason={taxExemptionReason}
              gstRate={selected.gstRate}
              onPaymentCategoryChange={setPaymentCategory}
              onGstApplicableChange={setGstApplicable}
              onTaxExemptionReasonChange={setTaxExemptionReason}
            />
            <div className="flex justify-between">
              <span className="text-on-surface-muted">Document Type</span>
              <span className="font-label text-on-surface">
                {gstApplicable ? "Tax Invoice (GST)" : "Bill of Supply (Exempt)"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-muted">Original Room Charges</span>
              <span>{formatInr(roomCharges)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-muted">Extension Charges</span>
              <span>{formatInr(extensionCharges)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-muted">Miscellaneous Charges</span>
              <span>{formatInr(miscCharges)}</span>
            </div>
            {parsedDiscount > 0 ? (
              <div className="flex justify-between text-success">
                <span>Discount</span>
                <span>-{formatInr(parsedDiscount)}</span>
              </div>
            ) : null}
            <div className="flex justify-between">
              <span className="text-on-surface-muted">
                GST ({gstRate > 0 ? `${gstRate}%` : "Excluded"})
              </span>
              <span>
                {formatInr(gstAmount)} ({formatInr(cgst)} + {formatInr(sgst)})
              </span>
            </div>
            <hr className="my-gutter-xs border-border" />
            <div className="flex justify-between font-label text-body-md text-on-surface">
              <span>Grand Total</span>
              <span>{formatInr(grandTotal)}</span>
            </div>
            <div className="flex justify-between text-on-surface-muted">
              <span>Previously Received</span>
              <span>{formatInr(paidAmount)}</span>
            </div>
            <div className="flex justify-between font-label text-body-md text-primary">
              <span>Outstanding Balance</span>
              <span>{formatInr(balanceDue)}</span>
            </div>
          </div>
        ) : null}

        <div className="mt-gutter-md flex flex-col gap-gutter-sm">
          <Button
            type="button"
            variant="primary"
            size="md"
            disabled={submitting !== null || !selected}
            onClick={() => handleCreate("issued")}
          >
            {submitting === "issued" ? "Issuing..." : "Generate & Issue Invoice"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="md"
            disabled={submitting !== null || !selected}
            onClick={() => handleCreate("draft")}
          >
            {submitting === "draft" ? "Saving..." : "Save as Draft"}
          </Button>
        </div>
      </aside>
    </div>
  );
}
