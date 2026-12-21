"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
// import { Select } from "@/components/ui/select";
import type { GstInvoiceSettingsData } from "@/server/services/gst-settings-service";

// const RESET_SEQUENCE_OPTIONS = [
//   "Never",
//   "Every financial year",
//   "Every calendar year",
// ] as const;

const controlClass =
  "h-10 rounded-control border border-border bg-surface-card px-gutter-md text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

export function GstInvoiceSettingsClient({
  initialSettings,
}: {
  initialSettings: GstInvoiceSettingsData;
}) {
  const [propertyGstin, setPropertyGstin] = useState(initialSettings.propertyGstin);
  const [accommodationHsnCode, setAccommodationHsnCode] = useState(
    initialSettings.accommodationHsnCode,
  );
  const [gstTaxPercentage, setGstTaxPercentage] = useState(
    String(initialSettings.gstTaxPercentage),
  );
  const [invoicePrefix, setInvoicePrefix] = useState(initialSettings.invoicePrefix);
  const [nextSequenceNumber, setNextSequenceNumber] = useState(initialSettings.nextSequenceNumber);
  const [resetSequence, setResetSequence] = useState(initialSettings.resetSequence);
  const [paymentTerms, setPaymentTerms] = useState(initialSettings.paymentTerms);
  const [defaultFooter, setDefaultFooter] = useState(initialSettings.defaultFooter);
  const [termsAndConditions, setTermsAndConditions] = useState(initialSettings.termsAndConditions);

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
          propertyGstin,
          accommodationHsnCode,
          gstTaxPercentage: parsedPct,
          invoicePrefix,
          nextSequenceNumber,
          resetSequence,
          paymentTerms,
          defaultFooter,
          termsAndConditions,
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
      setPropertyGstin(saved.propertyGstin);
      setAccommodationHsnCode(saved.accommodationHsnCode);
      setGstTaxPercentage(String(saved.gstTaxPercentage));
      setInvoicePrefix(saved.invoicePrefix);
      setNextSequenceNumber(saved.nextSequenceNumber);
      setResetSequence(saved.resetSequence);
      setPaymentTerms(saved.paymentTerms);
      setDefaultFooter(saved.defaultFooter);
      setTermsAndConditions(saved.termsAndConditions);
      setStatus({
        type: "success",
        message: `Saved. ${saved.gstTaxPercentage}% GST and invoice prefix ${saved.invoicePrefix} are now active.`,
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
      <div className="sticky top-16 z-10 -mx-gutter-xl -mt-gutter-xl flex flex-wrap items-center justify-between gap-gutter-md rounded-t-card border-b border-border bg-surface-card/95 px-gutter-xl py-gutter-md backdrop-blur-sm">
        <span className="font-supporting text-supporting-sm text-on-surface-muted">
          {validPct
            ? `Active GST rate: ${parsedPct}% (${halfPct}% CGST + ${halfPct}% SGST) · Next invoice: ${invoicePrefix}${nextSequenceNumber}`
            : "Enter a valid GST percentage between 0 and 100"}
        </span>
        <Button type="submit" variant="primary" size="md" disabled={saving}>
          {saving ? "Saving..." : "Save GST & invoice settings"}
        </Button>
      </div>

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
          GST Tax &amp; Registration
        </h2>
        <div className="grid gap-gutter-md md:grid-cols-3">
          {/* <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Default Property GSTIN
            <input
              type="text"
              maxLength={32}
              value={propertyGstin}
              onChange={(e) => setPropertyGstin(e.target.value)}
              className={controlClass}
            />
          </label>
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Accommodation HSN / SAC Code
            <input
              type="text"
              maxLength={24}
              value={accommodationHsnCode}
              onChange={(e) => setAccommodationHsnCode(e.target.value)}
              className={controlClass}
            />
          </label> */}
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
                ? `${parsedPct}% GST (${halfPct}% CGST + ${halfPct}% SGST).`
                : "Enter a percentage between 0 and 100."}
            </span>
          </label>
        </div>
      </section>

      {/* <section className="flex flex-col gap-gutter-md">
        <h2 className="border-b border-border pb-gutter-sm font-section text-section-heading text-on-surface">
          Invoice Numbering &amp; Terms
        </h2>
        <div className="grid gap-gutter-md md:grid-cols-2 lg:grid-cols-4">
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Invoice Prefix
            <input
              type="text"
              maxLength={32}
              value={invoicePrefix}
              onChange={(e) => setInvoicePrefix(e.target.value)}
              className={controlClass}
              required
            />
          </label>
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Next Sequence Number
            <input
              type="text"
              maxLength={32}
              value={nextSequenceNumber}
              onChange={(e) => setNextSequenceNumber(e.target.value)}
              className={controlClass}
              required
            />
          </label>
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Sequence Reset Policy
            <Select
              aria-label="Sequence reset policy"
              value={resetSequence}
              onChange={(e) =>
                setResetSequence(e.target.value as (typeof RESET_SEQUENCE_OPTIONS)[number])
              }
              wrapperClassName="relative w-full"
              className="h-10 w-full cursor-pointer pl-gutter-md pr-9"
              iconClassName="w-4 h-4 right-3"
            >
              {RESET_SEQUENCE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex flex-col gap-gutter-xs font-label text-label-md text-on-surface">
            Payment Terms
            <input
              type="text"
              maxLength={200}
              value={paymentTerms}
              onChange={(e) => setPaymentTerms(e.target.value)}
              className={controlClass}
            />
          </label>
        </div>
      </section> */}

      <section className="flex flex-col gap-gutter-md">
        <h2 className="border-b border-border pb-gutter-sm font-section text-section-heading text-on-surface">
          Invoice Defaults
        </h2>
        <div className="grid gap-gutter-md md:grid-cols-2">
          <div className="md:col-span-2">
            <RichTextEditor
              label="Default footer"
              value={defaultFooter}
              onChange={setDefaultFooter}
              placeholder="Enter default invoice footer text"
            />
          </div>
          <div className="md:col-span-2">
            <RichTextEditor
              label="Terms & Conditions"
              value={termsAndConditions}
              onChange={setTermsAndConditions}
              placeholder="Enter invoice terms and conditions"
              hint="These terms and conditions are automatically fetched into generated invoices."
            />
          </div>
        </div>
      </section>
    </form>
  );
}
