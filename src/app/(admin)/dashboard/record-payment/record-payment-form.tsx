"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

type Hotel = {
  id: string;
  name: string;
};

type TestPayment = {
  paymentId: string;
  status: string;
  providerReference: string;
  simulated: true;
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
      <select className={`h-10 ${fieldClass}`} name={name} defaultValue="" required={required}>
        <option value="" disabled>
          {placeholder}
        </option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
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
  const testApiEnabled = process.env.NODE_ENV !== "production";
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [hotelsLoading, setHotelsLoading] = useState(true);
  const [hotelError, setHotelError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [savedPayment, setSavedPayment] = useState<TestPayment | null>(null);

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
      const response = await fetch("/api/test/payments", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId: formString("hotelId"),
          bookingReference: formString("bookingReference") || undefined,
          paymentType: formString("paymentType"),
          amountMinorUnits,
          method: formString("method"),
          flow: formString("flow"),
          paymentReference: formString("paymentReference") || undefined,
          receivedBy: formString("receivedBy") || undefined,
          notes: formString("notes") || undefined,
          idempotencyKey: crypto.randomUUID(),
          outcome: "succeeded",
        }),
      });
      const body = (await response.json()) as ApiResponse<{ payment: TestPayment }>;
      if (!response.ok || !body.ok || !body.data) {
        throw new Error(body.error?.message || "Unable to save the test payment.");
      }

      setSavedPayment(body.data.payment);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Unable to save the test payment.");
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
              { value: "card", label: "Card" },
              { value: "upi", label: "UPI" },
            ]}
            required
          />
          <SelectField
            label="Payment flow"
            name="flow"
            placeholder="Select payment flow"
            options={[
              { value: "terminal", label: "Terminal" },
              { value: "remote", label: "Remote" },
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
            label="UTR / RRN / receipt reference"
            name="paymentReference"
            placeholder="Enter payment reference (optional)"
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
      {!testApiEnabled ? (
        <p role="status" className="font-supporting text-supporting-sm text-on-surface-muted">
          Payment testing is available only in development or test environments.
        </p>
      ) : null}
      {savedPayment ? (
        <p role="status" className="font-supporting text-supporting-sm text-on-surface">
          Simulated payment {savedPayment.paymentId} ({savedPayment.status}) saved in memory.
          Reference: {savedPayment.providerReference}. No real payment was made.
        </p>
      ) : null}

      <div className="flex justify-end gap-gutter-md">
        <Link href="/dashboard/payment-transactions" className={secondaryButtonClass}>
          Cancel
        </Link>
        <button
          type="submit"
          className={primaryButtonClass}
          disabled={!testApiEnabled || isSaving || hotelsLoading || hotels.length === 0}
        >
          {isSaving ? "Saving..." : "Save payment"}
        </button>
      </div>
    </form>
  );
}
