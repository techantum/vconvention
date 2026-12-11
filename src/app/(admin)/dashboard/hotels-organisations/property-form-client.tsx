"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  loadHotelGroundFloor,
  saveHotelGroundFloor,
} from "../room-inventory/room-inventory-data";
import type { HotelRecord } from "@/server/repositories/hotel-repository";

function validateEmail(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return "Email is required.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return "Enter a valid email address.";
  }
  return null;
}

function validatePhone(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^\+?[\d\s()-]+$/.test(trimmed)) {
    return "Enter a valid mobile number (10 to 15 digits).";
  }
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) {
    return "Enter a valid mobile number (10 to 15 digits).";
  }
  return null;
}

export function PropertyFormClient({
  initialHotel,
  suggestedCode,
  loadError,
}: {
  initialHotel: HotelRecord | null;
  suggestedCode?: string;
  loadError?: string | null;
}) {
  const router = useRouter();
  const isEditing = Boolean(initialHotel);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(initialHotel?.name ?? "");
  const code = initialHotel?.code ?? suggestedCode ?? "ORG 01";
  const [email, setEmail] = useState(initialHotel?.email ?? "");
  const [phone, setPhone] = useState(initialHotel?.phone ?? "");
  const [address, setAddress] = useState(initialHotel?.address ?? "");
  const [logoUrl, setLogoUrl] = useState<string | null>(initialHotel?.logoUrl ?? null);
  const [logoError, setLogoError] = useState(false);
  const [includeGroundFloor, setIncludeGroundFloor] = useState<boolean>(() =>
    initialHotel ? loadHotelGroundFloor(initialHotel.id, initialHotel.code) : false,
  );
  const [totalFloors, setTotalFloors] = useState(() => {
    if (initialHotel?.totalFloors == null) return "";
    const hasGround = loadHotelGroundFloor(initialHotel.id, initialHotel.code);
    return String(hasGround ? Math.max(0, initialHotel.totalFloors - 1) : initialHotel.totalFloors);
  });
  const [gstNumber, setGstNumber] = useState(initialHotel?.gstNumber ?? "");
  const [checkInTime, setCheckInTime] = useState(initialHotel?.checkInTime ?? "");
  const [checkOutTime, setCheckOutTime] = useState(initialHotel?.checkOutTime ?? "");
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(loadError ?? null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);

  async function handleLogoUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setError(null);
    setUploadingLogo(true);
    try {
      const formData = new FormData();
      formData.append("logo", file);
      if (initialHotel?.id) {
        formData.append("hotelId", initialHotel.id);
      }

      const response = await fetch("/api/hotels/logo", {
        method: "POST",
        credentials: "same-origin",
        body: formData,
      });
      const body = (await response.json()) as {
        ok?: boolean;
        data?: { logoUrl?: string };
        error?: { message?: string };
      };

      if (!response.ok || !body.ok || !body.data?.logoUrl) {
        throw new Error(body.error?.message ?? "Failed to upload hotel logo.");
      }

      setLogoError(false);
      setLogoUrl(body.data.logoUrl);
      if (initialHotel?.id) {
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload hotel logo.");
    } finally {
      setUploadingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = "";
    }
  }

  async function handleLogoRemove() {
    setError(null);
    if (!initialHotel?.id) {
      setLogoError(false);
      setLogoUrl(null);
      return;
    }

    setUploadingLogo(true);
    try {
      const response = await fetch(`/api/hotels/${encodeURIComponent(initialHotel.id)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ logoUrl: null }),
      });
      const body = (await response.json()) as {
        ok?: boolean;
        error?: { message?: string };
      };
      if (!response.ok || !body.ok) {
        throw new Error(body.error?.message ?? "Failed to remove hotel logo.");
      }
      setLogoError(false);
      setLogoUrl(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove hotel logo.");
    } finally {
      setUploadingLogo(false);
    }
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const nextEmailError = validateEmail(email);
    const nextPhoneError = validatePhone(phone);
    setEmailError(nextEmailError);
    setPhoneError(nextPhoneError);
    if (nextEmailError || nextPhoneError) {
      return;
    }

    setSubmitting(true);

    const payload = {
      name: name.trim(),
      ...(initialHotel ? {} : { code: code.trim().toUpperCase() }),
      email: email.trim(),
      phone: phone.trim() || null,
      address: address.trim() || null,
      logoUrl,
      totalFloors: (() => {
        const parsed = totalFloors.trim() ? Number.parseInt(totalFloors.trim(), 10) : null;
        if (parsed != null && Number.isFinite(parsed)) {
          return includeGroundFloor ? parsed + 1 : parsed;
        }
        return includeGroundFloor ? 1 : null;
      })(),
      gstNumber: gstNumber.trim().toUpperCase() || null,
      checkInTime: checkInTime.trim() || null,
      checkOutTime: checkOutTime.trim() || null,
      ...(isEditing ? {} : { status: "active" }),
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
        data?: { hotel?: { id?: string; code?: string } };
        error?: { message?: string };
      };

      if (!response.ok || !body.ok) {
        throw new Error(body.error?.message ?? "Failed to save property.");
      }

      saveHotelGroundFloor(
        body.data?.hotel?.id ?? initialHotel?.id,
        body.data?.hotel?.code ?? code,
        includeGroundFloor,
      );

      router.push("/dashboard/hotels-organisations");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save property.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col gap-6 p-6">
      <div className="sticky top-16 z-10 -mx-6 -mt-6 sticky top-16 z-10 -mx-6 -mt-6 flex flex-col gap-2 border-b border-border bg-surface/95 px-6 py-3 backdrop-blur-sm border-b border-border bg-surface px-6 py-4">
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
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-0.5">
            <h1 className="text-[26px] leading-8 font-semibold tracking-[-0.4px] text-on-surface">
              {isEditing ? "Edit Property" : "Add Property"}
            </h1>
            <p className="text-sm leading-5 text-on-surface-muted">
              {isEditing
                ? "Update property profile, contact details, and operational status."
                : "Register a hotel or organisation property and configure its status and contact details."}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/dashboard/hotels-organisations"
              className="inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface-card px-4 text-[13px] font-medium text-on-surface hover:bg-surface-muted"
            >
              Cancel
            </Link>
            <button
              type="submit"
              form="property-form"
              disabled={submitting}
              className="inline-flex h-10 items-center justify-center rounded-control bg-primary px-4 text-[13px] font-medium text-on-primary hover:bg-primary-hover disabled:opacity-60"
            >
              {submitting ? "Saving..." : isEditing ? "Update Property" : "Add Property"}
            </button>
          </div>
        </div>
      </div>

      <form
        id="property-form"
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
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="property-name" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Property Name <span className="text-error">*</span>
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
                Property Code <span className="text-error">*</span>
              </label>
              <input
                id="property-code"
                name="code"
                type="text"
                readOnly
                value={code}
                aria-readonly="true"
                className="h-10 cursor-not-allowed rounded-control border border-border bg-surface px-3 text-sm uppercase text-on-surface-muted focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="property-email" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Email <span className="text-error">*</span>
              </label>
              <input
                id="property-email"
                name="email"
                type="email"
                required
                maxLength={160}
                value={email}
                onChange={(e) => {
                  const next = e.target.value;
                  setEmail(next);
                  if (emailError) setEmailError(validateEmail(next));
                }}
                onBlur={() => setEmailError(validateEmail(email))}
                aria-invalid={Boolean(emailError)}
                placeholder="Enter property email"
                className={`h-10 rounded-control border bg-surface-card px-3 text-sm text-on-surface placeholder:text-on-surface-muted focus:ring-2 focus:outline-none ${emailError
                    ? "border-error focus:border-error focus:ring-error/20"
                    : "border-border focus:border-primary focus:ring-primary/20"
                  }`}
              />
              {emailError ? <p className="text-xs text-error">{emailError}</p> : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="property-phone" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Phone
              </label>
              <input
                id="property-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                maxLength={40}
                value={phone}
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^0-9+\s()-]/g, "");
                  const next = raw.startsWith("+")
                    ? `+${raw.slice(1).replace(/\+/g, "")}`
                    : raw.replace(/\+/g, "");
                  setPhone(next);
                  if (phoneError) setPhoneError(validatePhone(next));
                }}
                onBlur={() => setPhoneError(validatePhone(phone))}
                aria-invalid={Boolean(phoneError)}
                placeholder="Enter phone number"
                className={`h-10 rounded-control border bg-surface-card px-3 text-sm text-on-surface placeholder:text-on-surface-muted focus:ring-2 focus:outline-none ${phoneError
                    ? "border-error focus:border-error focus:ring-error/20"
                    : "border-border focus:border-primary focus:ring-primary/20"
                  }`}
              />
              {phoneError ? <p className="text-xs text-error">{phoneError}</p> : null}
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
              <label htmlFor="property-floors" className="text-[13px] leading-[18px] font-medium text-on-surface">
                Number of Floors
              </label>
              <input
                id="property-floors"
                name="totalFloors"
                type="number"
                min={includeGroundFloor ? 0 : 1}
                max={200}
                value={totalFloors}
                onChange={(e) => setTotalFloors(e.target.value)}
                placeholder="Enter number of floors"
                className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
              <label
                htmlFor="property-include-ground-floor"
                className="mt-1 inline-flex items-center gap-2 text-[13px] text-on-surface cursor-pointer w-fit select-none"
              >
                <input
                  id="property-include-ground-floor"
                  type="checkbox"
                  checked={includeGroundFloor}
                  onChange={(e) => setIncludeGroundFloor(e.target.checked)}
                  className="h-4 w-4 rounded border-border text-primary focus:ring-primary/20 cursor-pointer"
                />
                <span>Including Ground Floor (Optional)</span>
              </label>
              {includeGroundFloor && totalFloors.trim() ? (
                <span className="text-xs text-on-surface-muted">
                  Total floors counted: {(Number.parseInt(totalFloors.trim(), 10) || 0) + 1} (Ground
                  Floor + {Number.parseInt(totalFloors.trim(), 10) || 0} upper floor
                  {(Number.parseInt(totalFloors.trim(), 10) || 0) === 1 ? "" : "s"})
                </span>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="property-gst" className="text-[13px] leading-[18px] font-medium text-on-surface">
                GST Number
              </label>
              <input
                id="property-gst"
                name="gstNumber"
                type="text"
                maxLength={20}
                value={gstNumber}
                onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                placeholder="Enter GST number"
                className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm uppercase text-on-surface placeholder:text-on-surface-muted placeholder:normal-case focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="property-checkin" className="text-[13px] leading-[18px] font-medium text-on-surface">
                  Check-In Time
                </label>
                <input
                  id="property-checkin"
                  name="checkInTime"
                  type="time"
                  value={checkInTime}
                  onChange={(e) => setCheckInTime(e.target.value)}
                  className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="property-checkout" className="text-[13px] leading-[18px] font-medium text-on-surface">
                  Check-Out Time
                </label>
                <input
                  id="property-checkout"
                  name="checkOutTime"
                  type="time"
                  value={checkOutTime}
                  onChange={(e) => setCheckOutTime(e.target.value)}
                  className="h-10 rounded-control border border-border bg-surface-card px-3 text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5 md:col-span-2">
              <span className="text-[13px] leading-[18px] font-medium text-on-surface">Hotel Logo</span>
              <div className="flex flex-wrap items-center gap-4 rounded-control border border-border bg-surface p-4">
                <div className="flex h-16 w-28 shrink-0 items-center justify-center overflow-hidden rounded-control border border-border bg-surface-card p-2">
                  {logoUrl && !logoError ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={logoUrl}
                        alt={name || "Hotel logo"}
                        onError={() => setLogoError(true)}
                        className="max-h-full max-w-full object-contain"
                      />
                    </>
                  ) : (
                    <span className="text-xs text-on-surface-muted">No logo</span>
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={logoInputRef}
                      id="property-logo"
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={handleLogoUpload}
                      className="sr-only"
                    />
                    <label
                      htmlFor="property-logo"
                      className="inline-flex h-9 cursor-pointer items-center justify-center rounded-control border border-border bg-surface-card px-3 text-xs font-medium text-on-surface hover:bg-surface-muted"
                    >
                      {uploadingLogo ? "Uploading..." : logoUrl ? "Change Logo" : "Upload Logo"}
                    </label>
                    {logoUrl ? (
                      <button
                        type="button"
                        disabled={uploadingLogo}
                        onClick={() => void handleLogoRemove()}
                        className="inline-flex h-9 items-center justify-center rounded-control border border-border bg-surface-card px-3 text-xs font-medium text-error hover:bg-error-container/40 disabled:opacity-60"
                      >
                        Remove Logo
                      </button>
                    ) : null}
                  </div>
                  <p className="text-xs text-on-surface-muted">PNG, JPG, WEBP, or SVG up to 2MB.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {error ? (
          <p role="alert" className="rounded-control bg-error-container px-3 py-2 text-xs text-on-error-container">
            {error}
          </p>
        ) : null}
      </form>
    </main>
  );
}
