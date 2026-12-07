"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SmartSelect, type SmartSelectOption } from "../all-reservations/page-content";
import { PermissionGate } from "@/components/permissions/permission-gate";

type ReservationDetailDto = {
  id: string;
  walkInId: string | null;
  allocationId: string | null;
  bookingCode: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  hotelId: string;
  hotelName: string;
  roomId: string;
  roomNumber: string;
  categoryId: string;
  categoryName: string;
  sourceKey: string;
  sourceLabel: string;
  checkInDate: string;
  checkOutDate: string;
  totalPayable: number;
  status: "confirmed" | "checked_in" | "checked_out" | "cancelled";
  statusEditKey: string;
  statusLabel: string;
  statusTone: "success" | "info" | "warning" | "muted" | "error";
};

type CategoryOptionDto = {
  id: string;
  name: string;
  code: string;
  status: string;
};

type RoomOptionDto = {
  id: string;
  categoryId: string;
  categoryName: string;
  roomNumber: string;
  floor: string;
  status: string;
};

type EditFieldName =
  | "guestName"
  | "guestPhone"
  | "categoryId"
  | "roomId"
  | "checkInDate"
  | "checkOutDate"
  | "totalPayable";

const FLASH_TOAST_KEY = "vconvention.reservations.flashToast";

const BOOKING_SOURCE_OPTIONS: readonly SmartSelectOption[] = [
  { value: "walk-in", label: "Walk-In" },
  { value: "booking-com", label: "Booking.com" },
  { value: "makemytrip", label: "MakeMyTrip" },
  { value: "agoda", label: "Agoda" },
  { value: "direct", label: "Direct Booking" },
];

const RESERVATION_STATUS_OPTIONS: readonly SmartSelectOption[] = [
  { value: "confirmed", label: "Confirmed" },
  { value: "checked-in", label: "Checked In" },
  { value: "pending", label: "Pending Payment" },
  { value: "checked-out", label: "Checked Out" },
  { value: "cancelled", label: "Cancelled" },
];

class ApiRequestError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

async function apiJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: "same-origin", cache: "no-store", ...options });
  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    data?: T;
    error?: { message?: string; details?: Array<{ message?: string }> };
  };
  if (!res.ok || !body?.ok || body.data === undefined) {
    let errMsg = body?.error?.message || "Request failed";
    if (Array.isArray(body?.error?.details) && body.error.details.length > 0) {
      errMsg = body.error.details[0]?.message || errMsg;
    }
    throw new ApiRequestError(errMsg, res.status);
  }
  return body.data;
}

function statusPillClass(tone: ReservationDetailDto["statusTone"]): string {
  switch (tone) {
    case "info":
      return "inline-flex items-center px-2.5 py-1 rounded-full bg-info-container text-on-info-container font-supporting text-supporting-sm";
    case "warning":
      return "inline-flex items-center px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-supporting text-supporting-sm";
    case "error":
      return "inline-flex items-center px-2.5 py-1 rounded-full bg-error-container text-on-error-container font-supporting text-supporting-sm";
    case "muted":
      return "inline-flex items-center px-2.5 py-1 rounded-full bg-surface-muted text-on-surface-muted font-supporting text-supporting-sm";
    case "success":
    default:
      return "inline-flex items-center px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-supporting text-supporting-sm";
  }
}

function capitalizeWord(str: string): string {
  if (!str) return "";
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function inputClass(hasError: boolean, extra = ""): string {
  return `h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border font-body text-body-md focus:outline-none ${extra} ${
    hasError
      ? "border-error focus:border-error focus:ring-2 focus:ring-error/20"
      : "border-border focus:border-primary focus:ring-2 focus:ring-primary/20"
  }`;
}

export function AddEditReservationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedId = searchParams.get("id") ?? "";

  const [loading, setLoading] = useState(true);
  const [reservation, setReservation] = useState<ReservationDetailDto | null>(null);
  const [categories, setCategories] = useState<CategoryOptionDto[]>([]);
  const [rooms, setRooms] = useState<RoomOptionDto[]>([]);

  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [roomId, setRoomId] = useState("");
  const [checkInDate, setCheckInDate] = useState("");
  const [checkOutDate, setCheckOutDate] = useState("");
  const [sourceKey, setSourceKey] = useState("walk-in");
  const [totalPayable, setTotalPayable] = useState("0");
  const [statusKey, setStatusKey] = useState("confirmed");

  const [fieldErrors, setFieldErrors] = useState<Partial<Record<EditFieldName, string>>>({});
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);

  const showToast = useCallback((message: string, isError = false) => {
    setToast({ message, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const clearFieldError = useCallback((field: EditFieldName) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }, []);

  const setFieldError = useCallback((field: EditFieldName, msg: string | null) => {
    setFieldErrors((prev) => {
      if (!msg) {
        if (!prev[field]) return prev;
        const next = { ...prev };
        delete next[field];
        return next;
      }
      if (prev[field] === msg) return prev;
      return { ...prev, [field]: msg };
    });
  }, []);

  const loadReservation = useCallback(async () => {
    setLoading(true);
    setIsSaving(false);
    setToast(null);
    setErrorBanner(null);
    try {
      let targetId = requestedId;
      if (!targetId) {
        const listRes = await apiJson<{ reservations: ReservationDetailDto[] }>("/api/reservations");
        targetId = listRes.reservations[0]?.id ?? "";
      }

      if (!targetId) {
        setReservation(null);
        setErrorBanner("No reservation found to edit. Create a new Walk-In booking instead.");
        return;
      }

      const detail = await apiJson<{
        reservation: ReservationDetailDto;
        categories: CategoryOptionDto[];
        rooms: RoomOptionDto[];
      }>(`/api/reservations/${encodeURIComponent(targetId)}`);

      const res = detail.reservation;
      setReservation(res);
      setCategories(detail.categories ?? []);
      setRooms(detail.rooms ?? []);

      setGuestName(res.guestName);
      setGuestPhone(res.guestPhone);
      setCategoryId(res.categoryId);
      setRoomId(res.roomId);
      setCheckInDate(res.checkInDate);
      setCheckOutDate(res.checkOutDate);
      setSourceKey(res.sourceKey);
      setTotalPayable(String(res.totalPayable));
      setStatusKey(res.statusEditKey);
      setFieldErrors({});
    } catch (err: unknown) {
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setErrorBanner(err instanceof Error ? err.message : "Failed to load reservation.");
    } finally {
      setLoading(false);
    }
  }, [requestedId, router]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      return loadReservation();
    });
    return () => {
      active = false;
    };
  }, [loadReservation]);

  const categoryOptions = useMemo<SmartSelectOption[]>(() => {
    return categories.map((c) => ({ value: c.id, label: c.name }));
  }, [categories]);

  const roomsForCategory = useMemo(() => {
    return rooms.filter((r) => !categoryId || r.categoryId === categoryId);
  }, [categoryId, rooms]);

  const roomOptions = useMemo<SmartSelectOption[]>(() => {
    return roomsForCategory.map((r) => ({
      value: r.id,
      label: `Room ${r.roomNumber} — ${r.categoryName} (${capitalizeWord(r.status)})`,
    }));
  }, [roomsForCategory]);

  function validateSingleField(field: EditFieldName): string | null {
    switch (field) {
      case "guestName": {
        const trimmed = guestName.trim();
        if (trimmed.length < 2) return "Guest name must be at least 2 characters.";
        if (!/^[\p{L}\s.'-]+$/u.test(trimmed)) {
          return "Enter a valid full name using letters and spaces.";
        }
        return null;
      }
      case "guestPhone": {
        const cleaned = guestPhone.trim().replace(/^\+91/, "").replace(/[\s-]/g, "");
        if (!cleaned) {
          return reservation?.walkInId ? "Mobile number is required." : null;
        }
        if (!/^\d{10}$/.test(cleaned)) return "Mobile number must be exactly 10 digits.";
        if (!/^[6-9]\d{9}$/.test(cleaned)) return "Mobile number must start with 6, 7, 8, or 9.";
        return null;
      }
      case "categoryId":
        return categoryId ? null : "Please select a room category.";
      case "roomId":
        return roomId ? null : "Please select an assigned room.";
      case "checkInDate":
        return checkInDate ? null : "Please select check-in date.";
      case "checkOutDate":
        if (!checkOutDate) return "Please select check-out date.";
        if (checkInDate && checkOutDate <= checkInDate) {
          return "Check-out date must be after check-in date.";
        }
        return null;
      case "totalPayable": {
        const num = Number(totalPayable);
        if (!Number.isFinite(num) || num < 0) return "Enter a valid non-negative tariff amount.";
        return null;
      }
    }
  }

  function handleFieldBlur(field: EditFieldName) {
    setFieldError(field, validateSingleField(field));
  }

  function handleCategoryChange(nextCategoryId: string) {
    setCategoryId(nextCategoryId);
    clearFieldError("categoryId");
    const matchingRooms = rooms.filter((r) => r.categoryId === nextCategoryId);
    if (!matchingRooms.some((r) => r.id === roomId)) {
      setRoomId(matchingRooms[0]?.id ?? "");
      clearFieldError("roomId");
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reservation || isSaving) return;

    const fieldsToCheck: EditFieldName[] = [
      "guestName",
      "guestPhone",
      "categoryId",
      "roomId",
      "checkInDate",
      "checkOutDate",
      "totalPayable",
    ];
    const nextErrors: Partial<Record<EditFieldName, string>> = {};
    for (const f of fieldsToCheck) {
      const msg = validateSingleField(f);
      if (msg) nextErrors[f] = msg;
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      showToast("Please fix the highlighted fields.", true);
      return;
    }

    setFieldErrors({});
    setErrorBanner(null);
    setIsSaving(true);
    try {
      const cleanedPhone = guestPhone.trim().replace(/^\+91/, "").replace(/[\s-]/g, "");
      const res = await apiJson<{ reservation: ReservationDetailDto }>(
        `/api/reservations/${encodeURIComponent(reservation.id)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            guestName: guestName.trim(),
            guestPhone: cleanedPhone,
            categoryId,
            roomId,
            checkInDate,
            checkOutDate,
            sourceKey,
            totalPayable: Number(totalPayable),
            statusKey,
          }),
        },
      );

      const successMessage = `Reservation ${res.reservation.bookingCode} updated successfully.`;
      try {
        window.sessionStorage.setItem(FLASH_TOAST_KEY, successMessage);
      } catch {
        // Ignore storage errors
      }
      setIsSaving(false);
      setToast(null);
      router.replace("/dashboard/all-reservations");
    } catch (err: unknown) {
      setIsSaving(false);
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/login");
        return;
      }
      const msg = err instanceof Error ? err.message : "Failed to save reservation.";
      setErrorBanner(msg);
      showToast(msg, true);
    }
  }

  return (
    <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl w-full">
      <div className="sticky top-16 z-10 -mx-gutter-xl -mt-gutter-xl flex flex-col gap-gutter-sm border-b border-border bg-surface/95 px-gutter-xl py-gutter-md backdrop-blur-sm">
        <Link
          href="/dashboard/all-reservations"
          className="inline-flex items-center gap-gutter-xs text-on-surface-muted hover:text-primary w-fit"
        >
          <svg
            className="w-4 h-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m12 19-7-7 7-7" />
            <path d="M19 12H5" />
          </svg>
          <span data-design-text-token="label-md" className="font-label text-label-md">
            {"Back to All Reservations"}
          </span>
        </Link>
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h1
              data-design-text-token="page-title"
              className="font-title text-page-title text-on-surface"
            >
              {searchParams.get("mode") === "add" && !requestedId
                ? "Add Reservation"
                : "Edit Reservation"}
            </h1>
            <p
              data-design-text-token="body-md"
              className="font-body text-body-md text-on-surface-muted"
            >
              {
                "Create or modify booking dates, room allocation, guest details, and payment status at V Convention."
              }
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm lg:shrink-0">
            <div className="inline-flex items-center p-1 rounded-control bg-surface-muted border border-border">
              <PermissionGate
                permission="all_reservations.update"
                hotelId={reservation?.hotelId}
              >
                <button
                  type="button"
                  aria-current="page"
                  className="px-gutter-md py-1.5 rounded-control bg-surface-card text-on-surface border border-border shadow-sm font-label text-label-md"
                >
                  <span data-design-text-token="label-md">
                    {reservation ? `Edit: ${reservation.bookingCode}` : "Edit"}
                  </span>
                </button>
              </PermissionGate>
              <button
                type="button"
                onClick={() => router.push("/dashboard/walk-in-booking")}
                className="px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface font-label text-label-md"
              >
                <span data-design-text-token="label-md">{"New Booking"}</span>
              </button>
            </div>
            <Link
              href="/dashboard/all-reservations"
              className="inline-flex items-center justify-center h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
            >
              <span data-design-text-token="label-md">{"Cancel"}</span>
            </Link>
            <PermissionGate
              permission="all_reservations.update"
              hotelId={reservation?.hotelId}
            >
              <button
                type="submit"
                form="reservation-form"
                disabled={loading || !reservation || isSaving}
                className={`inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md disabled:opacity-60 ${
                  isSaving ? "cursor-wait" : ""
                }`}
              >
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                <span data-design-text-token="label-md">
                  {isSaving ? "Saving..." : "Save Reservation"}
                </span>
              </button>
            </PermissionGate>
          </div>
        </div>
      </div>

      {errorBanner ? (
        <div
          role="alert"
          className="px-gutter-lg py-gutter-md rounded-control border border-error/30 bg-error-container text-on-error-container font-body text-body-md"
        >
          {errorBanner}
        </div>
      ) : null}

      <form
        id="reservation-form"
        noValidate
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-xl"
      >
        <section className="flex flex-col gap-gutter-lg">
          <div className="pb-gutter-md border-b border-border flex items-center justify-between">
            <div>
              <h2
                data-design-text-token="section-heading"
                className="font-section text-section-heading text-on-surface"
              >
                {"Stay & Room Allocation"}
              </h2>
              <p
                data-design-text-token="supporting-sm"
                className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5"
              >
                {reservation
                  ? `Booking ${reservation.bookingCode} • Source: ${reservation.sourceLabel} • ${reservation.hotelName}`
                  : loading
                    ? "Loading reservation details..."
                    : "No reservation selected"}
              </p>
            </div>
            <span className={statusPillClass(reservation?.statusTone ?? "success")}>
              <span data-design-text-token="supporting-sm">
                {reservation ? reservation.statusLabel : "—"}
              </span>
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-guest"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Primary Guest"}
              </label>
              <input
                id="res-guest"
                type="text"
                disabled={loading || !reservation}
                value={guestName}
                onChange={(e) => {
                  setGuestName(e.target.value);
                  clearFieldError("guestName");
                }}
                onBlur={() => handleFieldBlur("guestName")}
                className={inputClass(Boolean(fieldErrors.guestName))}
              />
              {fieldErrors.guestName ? (
                <p
                  role="alert"
                  className="font-supporting text-supporting-sm text-on-error-container"
                >
                  {fieldErrors.guestName}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-phone"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Guest Phone"}
              </label>
              <input
                id="res-phone"
                type="tel"
                disabled={loading || !reservation}
                value={guestPhone}
                onChange={(e) => {
                  setGuestPhone(e.target.value);
                  clearFieldError("guestPhone");
                }}
                onBlur={() => handleFieldBlur("guestPhone")}
                className={inputClass(Boolean(fieldErrors.guestPhone), "tabular-nums")}
              />
              {fieldErrors.guestPhone ? (
                <p
                  role="alert"
                  className="font-supporting text-supporting-sm text-on-error-container"
                >
                  {fieldErrors.guestPhone}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-cat"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Room Category"}
              </label>
              <SmartSelect
                id="res-cat"
                ariaLabel="Room Category"
                value={categoryId}
                options={categoryOptions}
                placeholder="Select room category"
                disabled={loading || !reservation}
                hasError={Boolean(fieldErrors.categoryId)}
                onChange={handleCategoryChange}
                onBlur={() => handleFieldBlur("categoryId")}
              />
              {fieldErrors.categoryId ? (
                <p
                  role="alert"
                  className="font-supporting text-supporting-sm text-on-error-container"
                >
                  {fieldErrors.categoryId}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-room"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Assigned Room"}
              </label>
              <SmartSelect
                id="res-room"
                ariaLabel="Assigned Room"
                value={roomId}
                options={roomOptions}
                placeholder="Select assigned room"
                disabled={loading || !reservation}
                hasError={Boolean(fieldErrors.roomId)}
                onChange={(next) => {
                  setRoomId(next);
                  clearFieldError("roomId");
                }}
                onBlur={() => handleFieldBlur("roomId")}
              />
              {fieldErrors.roomId ? (
                <p
                  role="alert"
                  className="font-supporting text-supporting-sm text-on-error-container"
                >
                  {fieldErrors.roomId}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-checkin"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Check-In Date"}
              </label>
              <input
                id="res-checkin"
                type="date"
                disabled={loading || !reservation}
                value={checkInDate}
                onChange={(e) => {
                  setCheckInDate(e.target.value);
                  clearFieldError("checkInDate");
                  clearFieldError("checkOutDate");
                }}
                onBlur={() => handleFieldBlur("checkInDate")}
                className={inputClass(Boolean(fieldErrors.checkInDate))}
              />
              {fieldErrors.checkInDate ? (
                <p
                  role="alert"
                  className="font-supporting text-supporting-sm text-on-error-container"
                >
                  {fieldErrors.checkInDate}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-checkout"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Check-Out Date"}
              </label>
              <input
                id="res-checkout"
                type="date"
                disabled={loading || !reservation}
                value={checkOutDate}
                onChange={(e) => {
                  setCheckOutDate(e.target.value);
                  clearFieldError("checkOutDate");
                }}
                onBlur={() => handleFieldBlur("checkOutDate")}
                className={inputClass(Boolean(fieldErrors.checkOutDate))}
              />
              {fieldErrors.checkOutDate ? (
                <p
                  role="alert"
                  className="font-supporting text-supporting-sm text-on-error-container"
                >
                  {fieldErrors.checkOutDate}
                </p>
              ) : null}
            </div>
          </div>
        </section>
        <section className="flex flex-col gap-gutter-lg pt-gutter-md border-t border-border">
          <div>
            <h2
              data-design-text-token="section-heading"
              className="font-section text-section-heading text-on-surface"
            >
              {"Booking Status & Billing"}
            </h2>
            <p
              data-design-text-token="supporting-sm"
              className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5"
            >
              {"Total tariff, source channel, and reservation state."}
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-source"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Booking Source"}
              </label>
              <SmartSelect
                id="res-source"
                ariaLabel="Booking Source"
                value={sourceKey}
                options={BOOKING_SOURCE_OPTIONS}
                disabled={loading || !reservation}
                onChange={setSourceKey}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-amount"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Total Tariff (₹)"}
              </label>
              <input
                id="res-amount"
                type="number"
                min={0}
                step="any"
                disabled={loading || !reservation}
                value={totalPayable}
                onChange={(e) => {
                  setTotalPayable(e.target.value);
                  clearFieldError("totalPayable");
                }}
                onBlur={() => handleFieldBlur("totalPayable")}
                className={inputClass(Boolean(fieldErrors.totalPayable), "tabular-nums")}
              />
              {fieldErrors.totalPayable ? (
                <p
                  role="alert"
                  className="font-supporting text-supporting-sm text-on-error-container"
                >
                  {fieldErrors.totalPayable}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-status"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Reservation Status"}
              </label>
              <SmartSelect
                id="res-status"
                ariaLabel="Reservation Status"
                value={statusKey}
                options={RESERVATION_STATUS_OPTIONS}
                disabled={loading || !reservation}
                onChange={setStatusKey}
              />
            </div>
          </div>
        </section>
        {/* <footer className="pt-gutter-lg border-t border-border flex items-center justify-end gap-gutter-md">
          <Link
            href="/dashboard/all-reservations"
            className="inline-flex items-center justify-center h-10 px-gutter-lg rounded-control border border-border bg-surface-card text-on-surface hover:bg-surface-muted font-label text-label-md"
          >
            <span data-design-text-token="label-md">{"Cancel"}</span>
          </Link>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-gutter-sm h-10 px-gutter-lg rounded-control bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
          >
            {" "}
            <i data-lucide="check" className="w-4 h-4" aria-hidden="true"></i>{" "}
            <span data-design-text-token="label-md">{"Save Reservation"}</span>{" "}
          </button>
        </footer> */}
      </form>

      {toast ? (
        <div
          id="edit-reservation-toast"
          role="status"
          aria-live="polite"
          style={
            toast.isError
              ? undefined
              : {
                  backgroundColor: "#DCFCE7",
                  color: "#166534",
                  borderColor: "#86EFAC",
                }
          }
          className={`fixed top-5 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-50 px-gutter-lg py-gutter-md rounded-control border shadow-lg font-label text-label-md flex items-center gap-2 ${
            toast.isError
              ? "bg-error-container text-on-error-container border-error/30"
              : ""
          }`}
        >
          {!toast.isError ? (
            <svg
              style={{ color: "#16A34A" }}
              className="w-4 h-4 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          ) : null}
          <span>{toast.message}</span>
        </div>
      ) : null}
    </main>
  );
}
