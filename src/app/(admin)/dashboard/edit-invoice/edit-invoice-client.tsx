"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { InvoiceFolioButton, type InvoiceFolioData } from "@/app/(admin)/dashboard/invoice-folio-button";
import type { InvoiceDto } from "@/server/services/invoice-service";

const controlClass =
  "h-10 w-full rounded-control border border-border bg-surface-card px-gutter-md text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:bg-surface disabled:text-on-surface-muted";

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

function formatInr(amount: number) {
  return inr.format(Number.isFinite(amount) ? amount : 0);
}

export function EditInvoiceClient({
  invoice,
  folioData,
  isSuperAdmin,
}: {
  invoice: InvoiceDto;
  folioData: InvoiceFolioData;
  isSuperAdmin: boolean;
}) {
  const router = useRouter();
  const isLocked = invoice.status === "issued" || invoice.status === "void";

  const [invoiceDate, setInvoiceDate] = useState(invoice.invoiceDate);
  const [guestName, setGuestName] = useState(invoice.guestName);
  const [guestAddress, setGuestAddress] = useState(invoice.guestAddress);
  const [guestGstin, setGuestGstin] = useState(invoice.guestGstin);
  const [discountAmount, setDiscountAmount] = useState(String(invoice.discountAmount));
  const [paidAmount, setPaidAmount] = useState(String(invoice.paidAmount));
  const [notes, setNotes] = useState(invoice.notes);
  const [saving, setSaving] = useState<"draft" | "issued" | "void" | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const parsedDiscount = Math.max(0, Number(discountAmount) || 0);
  const parsedPaid = Math.max(0, Number(paidAmount) || 0);
  const subtotal = Math.max(
    0,
    invoice.roomCharges + invoice.extensionCharges + invoice.miscCharges - parsedDiscount,
  );
  const grandTotal = Math.round((subtotal + invoice.gstAmount) * 100) / 100;
  const balanceDue = Math.max(0, Math.round((grandTotal - parsedPaid) * 100) / 100);

  async function handleUpdate(nextStatus: "draft" | "issued" | "void") {
    setMessage(null);
    setSaving(nextStatus);
    try {
      const payload =
        nextStatus === "void"
          ? { status: "void", notes: notes.trim() }
          : {
              status: nextStatus,
              invoiceDate,
              guestName: guestName.trim(),
              guestAddress: guestAddress.trim(),
              guestGstin: guestGstin.trim(),
              discountAmount: parsedDiscount,
              paidAmount: parsedPaid,
              notes: notes.trim(),
            };

      const response = await fetch(`/api/invoices/${invoice.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });
      const body = (await response.json()) as {
        ok?: boolean;
        error?: { message?: string };
      };
      if (!response.ok || !body.ok) {
        setMessage({ type: "error", text: body.error?.message ?? "Failed to update invoice." });
        return;
      }

      setMessage({
        type: "success",
        text:
          nextStatus === "issued"
            ? "Invoice issued and locked against further edits."
            : nextStatus === "void"
              ? "Invoice marked as void."
              : "Draft invoice updated.",
      });
      router.refresh();
    } catch {
      setMessage({ type: "error", text: "Network error while updating invoice." });
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="flex flex-col gap-gutter-lg">
      {isLocked ? (
        <div
          role="status"
          className="rounded-control border border-warning/40 bg-warning-container/40 px-gutter-lg py-gutter-md font-supporting text-supporting-sm text-on-surface"
        >
          <strong>
            Invoice {invoice.invoiceNumber} is {invoice.status.toUpperCase()} and locked.
          </strong>{" "}
          Issued and voided invoices cannot be modified. You can view, print, or download the PDF
          copy below.
        </div>
      ) : null}

      {message ? (
        <div
          role="status"
          className={`rounded-control border px-gutter-md py-gutter-sm font-supporting text-supporting-sm ${
            message.type === "success"
              ? "border-success/30 bg-success-container/40 text-on-success-container"
              : "border-error/30 bg-error-container/40 text-error"
          }`}
        >
          {message.text}
        </div>
      ) : null}

      <section className="flex flex-col gap-gutter-lg rounded-card border border-border bg-surface-card p-gutter-xl">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-border pb-gutter-md">
          <div>
            <p className="font-supporting text-supporting-sm text-on-surface-muted">
              {invoice.hotelName} · Booking {invoice.bookingCode}
            </p>
            <h2 className="font-section text-section-heading text-on-surface">
              {invoice.invoiceNumber}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <span
              className={`rounded-full px-gutter-md py-gutter-xs font-supporting text-supporting-sm ${
                invoice.status === "issued"
                  ? "bg-success-container text-on-success-container"
                  : invoice.status === "void"
                    ? "bg-error-container text-on-error-container"
                    : "bg-warning-container text-on-warning-container"
              }`}
            >
              {invoice.status.charAt(0).toUpperCase() + invoice.status.slice(1)}
            </span>
            <InvoiceFolioButton invoice={folioData} showAllActions />
          </div>
        </div>

        <div className="grid gap-gutter-md md:grid-cols-2">
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Guest Name
            <input
              type="text"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              disabled={isLocked}
              className={controlClass}
            />
          </label>
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Invoice Date</span>
            <DatePicker value={invoiceDate} onChange={setInvoiceDate} disabled={isLocked} />
          </div>
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Guest / Corporate GSTIN
            <input
              type="text"
              value={guestGstin}
              onChange={(e) => setGuestGstin(e.target.value)}
              disabled={isLocked}
              className={controlClass}
            />
          </label>
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Guest Billing Address
            <input
              type="text"
              value={guestAddress}
              onChange={(e) => setGuestAddress(e.target.value)}
              disabled={isLocked}
              className={controlClass}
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
              disabled={isLocked}
              className={`${controlClass} [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
            />
          </label>
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Received Payments (INR)
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={paidAmount}
              onChange={(e) => setPaidAmount(e.target.value)}
              disabled={isLocked}
              className={`${controlClass} [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
            />
          </label>
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface md:col-span-2">
            Notes
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={isLocked}
              className={controlClass}
            />
          </label>
        </div>

        <div className="grid gap-gutter-sm rounded-control border border-border bg-surface p-gutter-md text-body-sm sm:grid-cols-3">
          <div>
            <p className="text-on-surface-muted">Room / Extension / Misc</p>
            <p className="font-label text-on-surface">
              {formatInr(invoice.roomCharges)} / {formatInr(invoice.extensionCharges)} /{" "}
              {formatInr(invoice.miscCharges)}
            </p>
          </div>
          <div>
            <p className="text-on-surface-muted">GST ({invoice.gstRate}%)</p>
            <p className="font-label text-on-surface">
              {formatInr(invoice.gstAmount)} ({formatInr(invoice.cgstAmount)} CGST +{" "}
              {formatInr(invoice.sgstAmount)} SGST)
            </p>
          </div>
          <div>
            <p className="text-on-surface-muted">Grand Total / Balance Due</p>
            <p className="font-label text-on-surface">
              {formatInr(grandTotal)} / <span className="text-primary">{formatInr(balanceDue)}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-gutter-md">
          <Button href="/dashboard/invoices" variant="secondary" size="md">
            Back to Invoices
          </Button>
          {!isLocked ? (
            <>
              <Button
                type="button"
                variant="secondary"
                size="md"
                disabled={saving !== null}
                onClick={() => handleUpdate("draft")}
              >
                {saving === "draft" ? "Saving..." : "Save Draft"}
              </Button>
              <Button
                type="button"
                variant="primary"
                size="md"
                disabled={saving !== null}
                onClick={() => handleUpdate("issued")}
              >
                {saving === "issued" ? "Issuing..." : "Save & Issue Invoice"}
              </Button>
            </>
          ) : invoice.status === "issued" && isSuperAdmin ? (
            <Button
              type="button"
              variant="danger"
              size="md"
              disabled={saving !== null}
              onClick={() => handleUpdate("void")}
            >
              {saving === "void" ? "Voiding..." : "Void Invoice"}
            </Button>
          ) : null}
        </div>
      </section>
    </div>
  );
}
