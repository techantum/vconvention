"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Select } from "@/components/ui/select";
import { PaymentCategoryFields } from "@/components/ui/payment-category-fields";
import { type PaymentCategory } from "@/lib/payments/payment-tax";

type Hotel = {
  id: string;
  name: string;
};

type SavedPayment = {
  id: string;
  status: string;
  providerReference: string | null;
  deduplicated?: boolean;
};

type ApiResponse<T> = {
  ok: boolean;
  data?: T;
  error?: { message?: string };
};

const fieldClass =
  "rounded-control border border-border bg-surface-card px-gutter-md text-body-md text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";
const primaryButtonClass =
  "inline-flex h-10 items-center justify-center rounded-control bg-primary px-gutter-lg font-label text-label-md text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-60";
const secondaryButtonClass =
  "inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface-card px-gutter-lg font-label text-label-md text-on-surface hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30";
const labelClass = "flex flex-col gap-gutter-xs font-label text-label-md text-on-surface";

function Field({
  label,
  name,
  placeholder,
  type = "text",
  required = false,
  step,
  min,
}: {
  label: string;
  name: string;
  placeholder: string;
  type?: "text" | "number";
  required?: boolean;
  step?: string;
  min?: string;
}) {
  return (
    <label className={labelClass}>
      {label}
      <input
        className={`h-10 ${fieldClass}`}
        name={name}
        type={type}
        placeholder={placeholder}
        required={required}
        step={step}
        min={min}
      />
    </label>
  );
}

function SelectField({
  label,
  name,
  placeholder,
  options,
  required = false,
}: {
  label: string;
  name: string;
  placeholder: string;
  options: { value: string; label: string }[];
  required?: boolean;
}) {
  return (
    <label className={labelClass}>
      {label}
      <Select
        aria-label={label}
        name={name}
        defaultValue=""
        required={required}
        wrapperClassName="relative w-full"
        className="w-full"
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
    </label>
  );
}

function amountToMinorUnits(value: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return null;

  const [whole, fraction = ""] = value.split(".");
  const wholeAmount = Number(whole);
  const fractionalAmount = Number(fraction.padEnd(2, "0"));
  if (
    !Number.isSafeInteger(wholeAmount) ||
    wholeAmount > Math.floor((Number.MAX_SAFE_INTEGER - fractionalAmount) / 100)
  ) {
    return null;
  }

  const amount = wholeAmount * 100 + fractionalAmount;
  return amount > 0 ? amount : null;
}

export function RecordPaymentForm() {
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [hotelsLoading, setHotelsLoading] = useState(true);
  const [hotelError, setHotelError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [savedPayment, setSavedPayment] = useState<SavedPayment | null>(null);
  const [paymentCategory, setPaymentCategory] = useState<PaymentCategory>("online");
  const [gstApplicable, setGstApplicable] = useState(true);
  const [taxExemptionReason, setTaxExemptionReason] = useState("");

  useEffect(() => {
    let active = true;

    async function loadHotels() {
      try {
        const response = await fetch("/api/hotels?status=active", {
          credentials: "same-origin",
          cache: "no-store",
        });
        const body = (await response.json()) as ApiResponse<{ hotels: Hotel[] }>;
        if (!response.ok || !body.ok || !body.data) {
          throw new Error(body.error?.message || "Unable to load hotels.");
        }
        if (active) setHotels(body.data.hotels);
      } catch (error) {
        if (active) {
          setHotelError(error instanceof Error ? error.message : "Unable to load hotels.");
        }
      } finally {
        if (active) setHotelsLoading(false);
      }
    }

    void loadHotels();
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    setSavedPayment(null);

    const formData = new FormData(event.currentTarget);
    const formString = (name: string) => {
      const value = formData.get(name);
      return typeof value === "string" ? value : "";
    };
    const amountMinorUnits = amountToMinorUnits(formString("amount"));
    if (amountMinorUnits === null) {
      setFormError("Enter an amount greater than zero with no more than two decimal places.");
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch("/api/payments", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId: formString("hotelId"),
          bookingCode: formString("bookingReference") || undefined,
          paymentType: formString("paymentType"),
          paymentCategory,
          gstApplicable,
          taxExemptionReason: !gstApplicable ? taxExemptionReason.trim() || null : null,
          amount: amountMinorUnits / 100,
          method: formString("method"),
          flow: formString("flow"),
          providerReference: formString("paymentReference") || undefined,
          retrievalReferenceNumber: formString("rrn") || undefined,
          receivedBy: formString("receivedBy") || undefined,
          notes: formString("notes") || undefined,
          idempotencyKey: crypto.randomUUID(),
          status: formString("status") || "succeeded",
        }),
      });
      const body = (await response.json()) as ApiResponse<{ payment: SavedPayment }>;
      if (!response.ok || !body.ok || !body.data) {
        throw new Error(body.error?.message || "Unable to save payment.");
      }

      setSavedPayment(body.data.payment);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Unable to save payment.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-xl">
      <section className="flex flex-col gap-gutter-lg">
        <h2 className="border-b border-border pb-gutter-md font-section text-section-heading text-on-surface">
          Transaction details
        </h2>
        <PaymentCategoryFields
          idPrefix="record-payment"
          paymentCategory={paymentCategory}
          gstApplicable={gstApplicable}
          taxExemptionReason={taxExemptionReason}
          onPaymentCategoryChange={setPaymentCategory}
          onGstApplicableChange={setGstApplicable}
          onTaxExemptionReasonChange={setTaxExemptionReason}
        />
        <div className="grid gap-gutter-lg md:grid-cols-2">
          <SelectField
            label="Hotel"
            name="hotelId"
            placeholder={hotelsLoading ? "Loading hotels..." : "Select a hotel"}
            options={hotels.map((hotel) => ({ value: hotel.id, label: hotel.name }))}
            required
          />
          <Field
            label="Booking reference"
            name="bookingReference"
            placeholder="Enter booking reference (optional)"
          />
          <SelectField
            label="Payment type"
            name="paymentType"
            placeholder="Select payment type"
            options={[
              { value: "edc", label: "EDC" },
              { value: "payment", label: "Payment" },
            ]}
            required
          />
          <SelectField
            label="Payment method"
            name="method"
            placeholder="Select payment method"
            options={[
              { value: "upi", label: "UPI" },
              { value: "debit_card", label: "Debit Card" },
              { value: "credit_card", label: "Credit Card" },
              { value: "cash", label: "Cash" },
            ]}
            required
          />
          <SelectField
            label="Payment flow"
            name="flow"
            placeholder="Select payment flow"
            options={[
              { value: "terminal", label: "EDC Terminal" },
              { value: "remote", label: "Remote / Online" },
              { value: "counter", label: "Front Desk Counter" },
            ]}
            required
          />
          <SelectField
            label="Payment status"
            name="status"
            placeholder="Select status"
            options={[
              { value: "succeeded", label: "Succeeded (Verified)" },
              { value: "pending", label: "Pending" },
              { value: "failed", label: "Failed" },
              { value: "cancelled", label: "Cancelled" },
            ]}
            required
          />
          <Field
            label="Amount received (₹)"
            name="amount"
            placeholder="Enter amount"
            type="number"
            step="0.01"
            min="0.01"
            required
          />
          <Field
            label="UTR / transaction reference"
            name="paymentReference"
            placeholder="Enter payment reference (optional)"
          />
          <Field
            label="EDC RRN / auth code"
            name="rrn"
            placeholder="Enter RRN (optional)"
          />
          <Field label="Received by" name="receivedBy" placeholder="Enter staff name (optional)" />
          <label className={`${labelClass} md:col-span-2`}>
            Notes
            <textarea
              className={`h-24 ${fieldClass} py-gutter-sm`}
              name="notes"
              placeholder="Add optional payment notes"
              maxLength={500}
            />
          </label>
        </div>
      </section>

      {hotelError ? (
        <p role="alert" className="font-supporting text-supporting-sm text-danger">
          {hotelError}
        </p>
      ) : null}
      {hotelError === "" && !hotelsLoading && hotels.length === 0 ? (
        <p role="alert" className="font-supporting text-supporting-sm text-danger">
          No active hotels are available for your account.
        </p>
      ) : null}
      {formError ? (
        <p role="alert" className="font-supporting text-supporting-sm text-danger">
          {formError}
        </p>
      ) : null}
      {savedPayment ? (
        <p role="status" className="rounded-control bg-success-container px-3 py-2 font-supporting text-supporting-sm text-on-success-container">
          Payment {savedPayment.id} ({savedPayment.status}) saved to database. Reference:{" "}
          {savedPayment.providerReference ?? "—"}.
        </p>
      ) : null}

      <div className="flex justify-end gap-gutter-md">
        <Link href="/dashboard/payment-transactions" className={secondaryButtonClass}>
          Cancel
        </Link>
        <button
          type="submit"
          className={primaryButtonClass}
          disabled={isSaving || hotelsLoading || hotels.length === 0}
        >
          {isSaving ? "Saving..." : "Save payment"}
        </button>
      </div>
    </form>
  );
}
