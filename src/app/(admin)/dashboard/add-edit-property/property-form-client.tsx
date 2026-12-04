"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { HotelRecord } from "@/server/repositories/hotel-repository";

export function PropertyFormClient({
  initialHotel,
  loadError,
}: {
  initialHotel: HotelRecord | null;
  loadError?: string | null;
}) {
  const router = useRouter();
  const isEditing = Boolean(initialHotel);

  const [name, setName] = useState(initialHotel?.name ?? "");
  const [code, setCode] = useState(initialHotel?.code ?? "");
  const [email, setEmail] = useState(initialHotel?.email ?? "");
  const [phone, setPhone] = useState(initialHotel?.phone ?? "");
  const [address, setAddress] = useState(initialHotel?.address ?? "");
  const [status, setStatus] = useState<"active" | "inactive">(initialHotel?.status ?? "active");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(loadError ?? null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    const payload = {
      name: name.trim(),
      code: code.trim().toUpperCase(),
      email: email.trim(),
      phone: phone.trim() || null,
      address: address.trim() || null,
      status,
    };

    try {
      const url = initialHotel
        ? `/api/hotels/${encodeURIComponent(initialHotel.id)}`
        : "/api/hotels";
      const method = initialHotel ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await response.json()) as {
        ok?: boolean;
        error?: { message?: string };
      };

      if (!response.ok || !body.ok) {
        throw new Error(body.error?.message ?? "Failed to save property.");
      }

      router.push("/dashboard/hotels-organisations");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save property.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex max-w-5xl flex-1 flex-col gap-6 p-6">
      <div className="flex flex-col gap-3">
        <Link
          href="/dashboard/hotels-organisations"
          className="inline-flex w-fit items-center gap-1.5 text-[13px] font-medium text-on-surface-muted hover:text-primary"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="m12 19-7-7 7-7" />
            <path d="M19 12H5" />
          </svg>
          <span>Back to Hotels / Organisations</span>
        </Link>
        <div className="flex flex-col gap-1">
          <h1 className="text-[26px] leading-8 font-semibold tracking-[-0.4px] text-on-surface">
            {isEditing ? "Edit Property" : "Add Property"}
          </h1>
          <p className="text-sm leading-5 text-on-surface-muted">
            {isEditing
              ? "Update property profile, contact details, and operational status."
              : "Register a hotel or organisation property and configure its status and contact details."}
          </p>
        </div>
      </div>

      <form
        onSubmit={onSubmit}
        className="flex flex-col gap-6 rounded-card border border-border bg-surface-card p-6"
      >
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div>
              <h2 className="text-[18px] leading-6 font-semibold tracking-[-0.2px] text-on-surface">
                Property Details
              </h2>
              <p className="mt-0.5 text-xs text-on-surface-muted">
                Identity, contact information, location, and operational status.
              </p>
            </div>
            <span
              className={
                status === "active"
                  ? "inline-flex items-center rounded-full bg-success-container px-2.5 py-1 text-xs text-on-success-container"
                  : "inline-flex items-center rounded-full bg-surface-muted px-2.5 py-1 text-xs text-on-surface-muted"
              }
            >
              {status === "active" ? "Active" : "Disabled"}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="property-name" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Property Name *
              </label>
              <input
                id="property-name"
                name="name"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter property name"
                className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="property-code" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Property Code *
              </label>
              <input
                id="property-code"
                name="code"
                type="text"
                required
                minLength={2}
                maxLength={32}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Enter property code"
                className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm uppercase text-on-surface placeholder:text-on-surface-muted placeholder:normal-case focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="property-email" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Email *
              </label>
              <input
                id="property-email"
                name="email"
                type="email"
                required
                maxLength={160}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter property email"
                className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="property-phone" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Phone
              </label>
              <input
                id="property-phone"
                name="phone"
                type="tel"
                maxLength={40}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Enter phone number"
                className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5 md:col-span-2">
              <label htmlFor="property-address" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Address / Location
              </label>
              <input
                id="property-address"
                name="address"
                type="text"
                maxLength={300}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Enter property address"
                className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="property-status" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Status
              </label>
              <select
                id="property-status"
                name="status"
                value={status}
                onChange={(e) => setStatus(e.target.value === "inactive" ? "inactive" : "active")}
                className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              >
                <option value="active">Active</option>
                <option value="inactive">Disabled</option>
              </select>
            </div>
          </div>
        </section>

        {error ? (
          <p role="alert" className="rounded-control bg-error-container px-3 py-2 text-xs text-on-error-container">
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
          <Link
            href="/dashboard/hotels-organisations"
            className="inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface-card px-4 text-[13px] font-medium text-on-surface hover:bg-surface-muted"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-10 items-center justify-center rounded-control bg-primary px-4 text-[13px] font-medium text-on-primary hover:bg-primary-hover disabled:opacity-60"
          >
            {submitting ? "Saving..." : isEditing ? "Update Property" : "Create Property"}
          </button>
        </div>
      </form>
    </main>
  );
}
