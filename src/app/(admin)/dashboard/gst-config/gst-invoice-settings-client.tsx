"use client";

import { useState, type FormEvent } from "react";
import type { GstInvoiceSettingsData } from "@/server/services/gst-settings-service";

const RESET_OPTIONS = [
  "Never",
  "Every financial year",
  "Every calendar year",
] as const;

const controlClass =
  "h-10 rounded-control border border-border bg-surface-card px-gutter-md text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";
const buttonClass =
  "inline-flex h-10 items-center justify-center rounded-control bg-primary px-gutter-lg font-label text-label-md text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-60 cursor-pointer";

export function GstInvoiceSettingsClient({
  initialSettings,
}: {
  initialSettings: GstInvoiceSettingsData;
}) {
  const [gstTaxPercentage, setGstTaxPercentage] = useState(
    String(initialSettings.gstTaxPercentage),
  );
  const [invoicePrefix, setInvoicePrefix] = useState(initialSettings.invoicePrefix);
  const [nextSequenceNumber, setNextSequenceNumber] = useState(initialSettings.nextSequenceNumber);
  const [resetSequence, setResetSequence] = useState<GstInvoiceSettingsData["resetSequence"]>(
    initialSettings.resetSequence,
  );
  const [defaultFooter, setDefaultFooter] = useState(initialSettings.defaultFooter);
  const [paymentTerms, setPaymentTerms] = useState(initialSettings.paymentTerms);

  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const parsedPct = Number(gstTaxPercentage);
  const validPct = Number.isFinite(parsedPct) && parsedPct >= 0 && parsedPct <= 100;
  const halfPct = validPct ? Math.round((parsedPct / 2) * 100) / 100 : 0;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus(null);

    if (!validPct) {
      setStatus({
        type: "error",
        message: "Please enter a valid GST tax percentage between 0 and 100.",
      });
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/gst-settings", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          gstTaxPercentage: parsedPct,
          invoicePrefix,
          nextSequenceNumber,
          resetSequence,
          defaultFooter,
          paymentTerms,
        }),
      });
      const body = (await response.json()) as {
        ok?: boolean;
        data?: { settings?: GstInvoiceSettingsData };
        error?: { message?: string };
      };

      if (!response.ok || !body.ok || !body.data?.settings) {
        setStatus({
          type: "error",
          message: body.error?.message ?? "Failed to save GST & invoice settings.",
        });
        return;
      }

      const saved = body.data.settings;
      setGstTaxPercentage(String(saved.gstTaxPercentage));
      setInvoicePrefix(saved.invoicePrefix);
      setNextSequenceNumber(saved.nextSequenceNumber);
      setResetSequence(saved.resetSequence);
      setDefaultFooter(saved.defaultFooter);
      setPaymentTerms(saved.paymentTerms);
      setStatus({
        type: "success",
        message: `Saved. ${saved.gstTaxPercentage}% GST will now be applied.`,
      });
    } catch {
      setStatus({
        type: "error",
        message: "Network error while saving GST & invoice settings.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-gutter-xl rounded-card border border-border bg-surface-card p-gutter-xl"
    >
      {status ? (
        <div
          role="status"
          className={`rounded-control border px-gutter-md py-gutter-sm font-supporting text-supporting-sm ${
            status.type === "success"
              ? "border-success/30 bg-success-container/40 text-on-success-container"
              : "border-error/30 bg-error-container/40 text-error"
          }`}
        >
          {status.message}
        </div>
      ) : null}

      <section className="flex flex-col gap-gutter-md">
        <h2 className="border-b border-border pb-gutter-sm font-section text-section-heading text-on-surface">
          GST Tax
        </h2>
        <div className="grid gap-gutter-md md:grid-cols-2">
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            GST tax percentage (%)
            <input
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={gstTaxPercentage}
              onChange={(e) => setGstTaxPercentage(e.target.value)}
              className={controlClass}
              required
            />
            <span className="font-supporting text-supporting-sm text-on-surface-muted">
              {validPct
                ? `${parsedPct}% GST will be applied (${halfPct}% CGST + ${halfPct}% SGST).`
                : "Enter a percentage between 0 and 100."}
            </span>
          </label>
        </div>
      </section>

      <section className="flex flex-col gap-gutter-md">
        <h2 className="border-b border-border pb-gutter-sm font-section text-section-heading text-on-surface">
          Invoice numbering
        </h2>
        <div className="grid gap-gutter-md md:grid-cols-2">
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Invoice prefix
            <input
              type="text"
              value={invoicePrefix}
              onChange={(e) => setInvoicePrefix(e.target.value)}
              className={controlClass}
              required
            />
          </label>
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Next sequence number
            <input
              type="text"
              value={nextSequenceNumber}
              onChange={(e) => setNextSequenceNumber(e.target.value)}
              className={controlClass}
              required
            />
          </label>
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Reset sequence
            <select
              value={resetSequence}
              onChange={(e) =>
                setResetSequence(e.target.value as GstInvoiceSettingsData["resetSequence"])
              }
              className={controlClass}
            >
              {RESET_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <section className="flex flex-col gap-gutter-md">
        <h2 className="border-b border-border pb-gutter-sm font-section text-section-heading text-on-surface">
          Invoice defaults
        </h2>
        <div className="grid gap-gutter-md md:grid-cols-2">
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Default footer
            <input
              type="text"
              value={defaultFooter}
              onChange={(e) => setDefaultFooter(e.target.value)}
              className={controlClass}
            />
          </label>
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Payment terms
            <input
              type="text"
              value={paymentTerms}
              onChange={(e) => setPaymentTerms(e.target.value)}
              className={controlClass}
            />
          </label>
        </div>
      </section>

      <div className="flex justify-end">
        <button type="submit" disabled={saving} className={buttonClass}>
          {saving ? "Saving..." : "Save GST & invoice settings"}
        </button>
      </div>
    </form>
  );
}
