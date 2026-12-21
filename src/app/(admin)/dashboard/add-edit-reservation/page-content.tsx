"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { PhoneInput } from "@/components/ui/phone-input";
import { type PaymentCategory } from "@/lib/payments/payment-tax";
import { PaymentCategoryFields } from "@/components/ui/payment-category-fields";
import { Toast } from "@/components/ui/toast";
import {
  formatPhoneValue,
  splitPhoneNumber,
  validateNationalMobile,
} from "@/lib/utils/phone";
import { SmartSelect, type SmartSelectOption } from "../all-reservations/page-content";
import { PermissionGate } from "@/components/permissions/permission-gate";
import { displayHotelName } from "@/lib/hotels/hotel-display";
import { getRouteState } from "@/lib/navigation/clean-route-state";
import {
  findRoomAvailabilityConflict,
  formatRoomConflictWarning,
  type RoomOccupiedWindow,
} from "@/lib/reservations/availability";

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
  advanceAmount: number;
  dueAmount: number;
  adults: number;
  children: number;
  idProofType: string;
  specialRequests: string;
  paymentMode: string;
  paymentCategory?: PaymentCategory;
  gstApplicable?: boolean;
  taxExemptionReason?: string | null;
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
  | "guestEmail"
  | "categoryId"
  | "roomId"
  | "checkInDate"
  | "checkOutDate";

const FLASH_TOAST_KEY = "vconvention.reservations.flashToast";

const ADULT_OPTIONS: readonly SmartSelectOption[] = [1, 2, 3, 4, 5, 6].map((n) => ({
  value: String(n),
  label: n === 1 ? "1 Adult" : `${n} Adults`,
}));

const CHILDREN_OPTIONS: readonly SmartSelectOption[] = [0, 1, 2, 3, 4].map((n) => ({
  value: String(n),
  label: n === 1 ? "1 Child" : `${n} Children`,
}));

const ID_PROOF_OPTIONS: readonly SmartSelectOption[] = [
  { value: "", label: "Select ID proof type" },
  { value: "aadhaar", label: "Aadhaar Card" },
  { value: "passport", label: "Passport" },
  { value: "dl", label: "Driving License" },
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

type AddEditReservationContentProps = {
  fixedMode?: "add" | "edit";
};

export function AddEditReservationContent({ fixedMode }: AddEditReservationContentProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedId = searchParams.get("id") ?? "";

  const [loading, setLoading] = useState(true);
  const [reservation, setReservation] = useState<ReservationDetailDto | null>(null);
  const [hintedHotelName, setHintedHotelName] = useState("");
  const [categories, setCategories] = useState<CategoryOptionDto[]>([]);
  const [rooms, setRooms] = useState<RoomOptionDto[]>([]);
  const [occupiedWindows, setOccupiedWindows] = useState<RoomOccupiedWindow[]>([]);

  const [guestName, setGuestName] = useState("");
  const [guestCountryCode, setGuestCountryCode] = useState("+91");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [idProofType, setIdProofType] = useState("");
  const [specialRequests, setSpecialRequests] = useState("");
  const [adults, setAdults] = useState("1");
  const [children, setChildren] = useState("0");
  const [categoryId, setCategoryId] = useState("");
  const [roomId, setRoomId] = useState("");
  const [checkInDate, setCheckInDate] = useState("");
  const [checkOutDate, setCheckOutDate] = useState("");
  const [sourceKey, setSourceKey] = useState("walk-in");
  const [paymentMode, setPaymentMode] = useState("upi");
  const [paymentCategory, setPaymentCategory] = useState<PaymentCategory>("online");
  const [gstApplicable, setGstApplicable] = useState(true);
  const [taxExemptionReason, setTaxExemptionReason] = useState("");
  const [advanceAmount, setAdvanceAmount] = useState("0");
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
        occupiedWindows?: RoomOccupiedWindow[];
      }>(`/api/reservations/${encodeURIComponent(targetId)}`);

      const res = detail.reservation;
      setReservation(res);
      setCategories(detail.categories ?? []);
      setRooms(detail.rooms ?? []);
      setOccupiedWindows(detail.occupiedWindows ?? []);

      const splitPhone = splitPhoneNumber(res.guestPhone);
      setGuestName(res.guestName);
      setGuestCountryCode(splitPhone.countryCode);
      setGuestPhone(splitPhone.nationalNumber);
      setGuestEmail(res.guestEmail ?? "");
      setIdProofType(res.idProofType ?? "");
      setSpecialRequests(res.specialRequests ?? "");
      setAdults(String(res.adults || 1));
      setChildren(String(res.children ?? 0));
      setCategoryId(res.categoryId);
      setRoomId(res.roomId);
      setCheckInDate(res.checkInDate);
      setCheckOutDate(res.checkOutDate);
      setSourceKey(res.sourceKey);
      setPaymentMode(
        res.paymentMode === "upi" ||
          res.paymentMode === "edc" ||
          res.paymentMode === "cash" ||
          res.paymentMode === "later"
          ? res.paymentMode
          : "upi",
      );
      setPaymentCategory(res.paymentCategory === "offline" ? "offline" : "online");
      setGstApplicable(res.gstApplicable ?? true);
      setTaxExemptionReason(res.taxExemptionReason ?? "");
      setAdvanceAmount(String(res.advanceAmount ?? 0));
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
    const hint = getRouteState<{ reservationId?: string; hotelName?: string }>(
      "edit-reservation-hotel",
    );
    const matchesTarget = !requestedId || !hint.reservationId || hint.reservationId === requestedId;
    if (matchesTarget && hint.hotelName) {
      void Promise.resolve().then(() => {
        if (active) setHintedHotelName(hint.hotelName ?? "");
      });
    }
    return () => {
      active = false;
    };
  }, [requestedId]);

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

  const activeHotelName = reservation?.hotelName
    ? displayHotelName(reservation.hotelName)
    : hintedHotelName;

  const categoryOptions = useMemo<SmartSelectOption[]>(() => {
    return categories.map((c) => ({ value: c.id, label: c.name }));
  }, [categories]);

  const roomsForCategory = useMemo(() => {
    return rooms.filter((r) => !categoryId || r.categoryId === categoryId);
  }, [categoryId, rooms]);

  const selectedRoom = useMemo(() => {
    return rooms.find((r) => r.id === roomId) ?? null;
  }, [rooms, roomId]);

  const isActiveStayStatus = statusKey !== "cancelled" && statusKey !== "checked-out";

  const roomConflictWarning = useMemo(() => {
    if (!reservation || !isActiveStayStatus || !roomId) return null;
    if (
      selectedRoom &&
      (selectedRoom.status === "maintenance" || selectedRoom.status === "cleaning") &&
      roomId !== reservation.roomId
    ) {
      return `Room ${selectedRoom.roomNumber} is currently under ${selectedRoom.status}. Please select an available room.`;
    }
    if (!checkInDate || !checkOutDate || checkOutDate <= checkInDate) return null;
    const conflict = findRoomAvailabilityConflict({
      roomId,
      checkInDate,
      checkOutDate,
      windows: occupiedWindows,
    });
    if (!conflict) return null;
    return formatRoomConflictWarning(
      conflict,
      selectedRoom?.roomNumber ?? reservation.roomNumber,
    );
  }, [
    reservation,
    isActiveStayStatus,
    roomId,
    selectedRoom,
    checkInDate,
    checkOutDate,
    occupiedWindows,
  ]);

  const roomOptions = useMemo<SmartSelectOption[]>(() => {
    const hasValidRange = Boolean(checkInDate && checkOutDate && checkOutDate > checkInDate);
    return roomsForCategory.map((r) => {
      if (isActiveStayStatus && hasValidRange) {
        const conflict = findRoomAvailabilityConflict({
          roomId: r.id,
          checkInDate,
          checkOutDate,
          windows: occupiedWindows,
        });
        if (conflict) {
          const reason =
            conflict.kind === "block"
              ? `Blocked ${conflict.checkInDate} to ${conflict.checkOutDate}`
              : `Booked ${conflict.checkInDate} to ${conflict.checkOutDate}`;
          return {
            value: r.id,
            label: `Room ${r.roomNumber} — ${r.categoryName} (${reason})`,
          };
        }
      }
      return {
        value: r.id,
        label: `Room ${r.roomNumber} — ${r.categoryName} (${capitalizeWord(r.status)})`,
      };
    });
  }, [roomsForCategory, isActiveStayStatus, checkInDate, checkOutDate, occupiedWindows]);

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
        return validateNationalMobile(guestCountryCode, guestPhone, {
          required: Boolean(reservation?.walkInId),
          requiredMessage: "Mobile number is required.",
          invalidMessage: "Enter a valid mobile number",
        });
      }
      case "guestEmail": {
        const trimmed = guestEmail.trim();
        if (!trimmed) return null;
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
          return "Enter a valid email address (e.g., guest@domain.com).";
        }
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
    }
  }

  function handleFieldBlur(field: EditFieldName) {
    setFieldError(field, validateSingleField(field));
  }

  function handleCategoryChange(nextCategoryId: string) {
    setCategoryId(nextCategoryId);
    clearFieldError("categoryId");
    setErrorBanner(null);
    const matchingRooms = rooms.filter((r) => r.categoryId === nextCategoryId);
    if (!matchingRooms.some((r) => r.id === roomId)) {
      const hasValidRange = Boolean(checkInDate && checkOutDate && checkOutDate > checkInDate);
      const preferredRoom =
        (isActiveStayStatus && hasValidRange
          ? matchingRooms.find(
              (r) =>
                r.status !== "maintenance" &&
                r.status !== "cleaning" &&
                !findRoomAvailabilityConflict({
                  roomId: r.id,
                  checkInDate,
                  checkOutDate,
                  windows: occupiedWindows,
                }),
            )
          : undefined) ?? matchingRooms[0];
      setRoomId(preferredRoom?.id ?? "");
      clearFieldError("roomId");
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reservation || isSaving) return;

    const fieldsToCheck: EditFieldName[] = [
      "guestName",
      "guestPhone",
      "guestEmail",
      "categoryId",
      "roomId",
      "checkInDate",
      "checkOutDate",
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

    if (roomConflictWarning) {
      setFieldErrors({ roomId: roomConflictWarning });
      setErrorBanner(roomConflictWarning);
      showToast(roomConflictWarning, true);
      return;
    }

    setFieldErrors({});
    setErrorBanner(null);
    setIsSaving(true);
    try {
      const res = await apiJson<{ reservation: ReservationDetailDto }>(
        `/api/reservations/${encodeURIComponent(reservation.id)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            guestName: guestName.trim(),
            guestPhone: formatPhoneValue(guestCountryCode, guestPhone),
            guestEmail: guestEmail.trim(),
            adults: Number(adults) || 1,
            children: Number(children) || 0,
            idProofType,
            specialRequests: specialRequests.trim() || null,
            paymentMode,
            paymentCategory,
            gstApplicable,
            taxExemptionReason: !gstApplicable ? taxExemptionReason.trim() || null : null,
            advanceAmount: paymentMode === "later" ? 0 : Number(advanceAmount) || 0,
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
      if (err instanceof ApiRequestError && err.status === 409) {
        setFieldError("roomId", msg);
        // Refresh occupancy windows in case another booking was created concurrently
        apiJson<{ occupiedWindows?: RoomOccupiedWindow[] }>(
          `/api/reservations/${encodeURIComponent(reservation.id)}`,
        )
          .then((fresh) => {
            if (Array.isArray(fresh.occupiedWindows)) {
              setOccupiedWindows(fresh.occupiedWindows);
            }
          })
          .catch(() => {
            // Keep existing message on transient refresh failure
          });
      }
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
              {fixedMode === "edit"
                ? "Edit Reservation"
                : fixedMode === "add" || (searchParams.get("mode") === "add" && !requestedId)
                  ? "Add Reservation"
                  : "Edit Reservation"}
            </h1>
            <p
              data-design-text-token="body-md"
              className="font-body text-body-md text-on-surface-muted"
            >
              {`Create or modify booking dates, room allocation, guest details, and payment status${
                activeHotelName ? ` at ${activeHotelName}` : ""
              }.`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm lg:shrink-0">
            {!fixedMode ? (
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
                  onClick={() => router.push("/dashboard/add-reservation")}
                  className="px-gutter-md py-1.5 rounded-control text-on-surface-muted hover:text-on-surface font-label text-label-md cursor-pointer"
                >
                  <span data-design-text-token="label-md">{"New Booking"}</span>
                </button>
              </div>
            ) : null}
            <Button variant="secondary" href="/dashboard/all-reservations">
              <span data-design-text-token="label-md">{"Cancel"}</span>
            </Button>
            <PermissionGate
              permission="all_reservations.update"
              hotelId={reservation?.hotelId}
            >
              <Button
                type="submit"
                form="reservation-form"
                variant="primary"
                disabled={loading || !reservation || isSaving || Boolean(roomConflictWarning)}
                title={roomConflictWarning ?? undefined}
                className={isSaving ? "cursor-wait" : ""}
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
                  {isSaving
                    ? "Saving..."
                    : fixedMode === "edit"
                      ? "Update Reservation"
                      : "Save Reservation"}
                </span>
              </Button>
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

      {loading ? (
        <div
          role="status"
          aria-live="polite"
          className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col items-center justify-center gap-gutter-md min-h-[320px]"
        >
          <span
            aria-hidden="true"
            className="h-8 w-8 rounded-full border-2 border-border border-t-[var(--color-primary)] animate-spin"
          />
          <p className="font-body text-body-md text-on-surface-muted">
            Loading reservation details...
          </p>
        </div>
      ) : (
      <form
        id="reservation-form"
        noValidate
        onSubmit={(e) => void handleSubmit(e)}
        className="flex flex-col gap-gutter-lg"
      >
        {/* Section 1: Stay & Room Selection (matches Walk-In Booking) */}
        <section className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-lg">
          <div className="pb-gutter-md border-b border-border flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                data-design-text-token="section-heading"
                className="font-section text-section-heading text-on-surface"
              >
                {"Stay & Room Selection"}
              </h2>
              <p
                data-design-text-token="supporting-sm"
                className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5"
              >
                {reservation
                  ? `Booking ${reservation.bookingCode} • Source: ${reservation.sourceLabel}`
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
            <div className="flex flex-col gap-1.5 md:col-span-2">
              <label
                htmlFor="res-hotel"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Hotel / Organisation"}
              </label>
              <input
                id="res-hotel"
                type="text"
                readOnly
                disabled
                value={activeHotelName}
                className="h-10 px-gutter-md rounded-control bg-surface-muted text-on-surface-muted border border-border font-body text-body-md cursor-not-allowed"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-checkin"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Check-In Date"} <span className="text-error">*</span>
              </label>
              <DatePicker
                id="res-checkin"
                aria-label="Check-In Date"
                placeholder="Select check-in date"
                disabled={!reservation}
                value={checkInDate}
                onChange={(val) => {
                  setCheckInDate(val);
                  clearFieldError("checkInDate");
                  clearFieldError("checkOutDate");
                  clearFieldError("roomId");
                  setErrorBanner(null);
                }}
                className={`w-full ${
                  fieldErrors.checkInDate ? "border-error focus:border-error focus:ring-error/20" : ""
                }`}
              />
              {fieldErrors.checkInDate ? (
                <p role="alert" className="font-supporting text-supporting-sm text-error">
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
                {"Check-Out Date"} <span className="text-error">*</span>
              </label>
              <DatePicker
                id="res-checkout"
                aria-label="Check-Out Date"
                placeholder="Select check-out date"
                min={checkInDate || undefined}
                disabled={!reservation}
                value={checkOutDate}
                onChange={(val) => {
                  setCheckOutDate(val);
                  clearFieldError("checkOutDate");
                  clearFieldError("roomId");
                  setErrorBanner(null);
                }}
                className={`w-full ${
                  fieldErrors.checkOutDate ? "border-error focus:border-error focus:ring-error/20" : ""
                }`}
              />
              {fieldErrors.checkOutDate ? (
                <p role="alert" className="font-supporting text-supporting-sm text-error">
                  {fieldErrors.checkOutDate}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-cat"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Room Category"} <span className="text-error">*</span>
              </label>
              <SmartSelect
                id="res-cat"
                ariaLabel="Room Category"
                value={categoryId}
                options={categoryOptions}
                placeholder="Select room category"
                disabled={!reservation}
                hasError={Boolean(fieldErrors.categoryId)}
                onChange={handleCategoryChange}
                onBlur={() => handleFieldBlur("categoryId")}
              />
              {fieldErrors.categoryId ? (
                <p role="alert" className="font-supporting text-supporting-sm text-error">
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
                {"Assigned Room"} <span className="text-error">*</span>
              </label>
              <SmartSelect
                id="res-room"
                ariaLabel="Assigned Room"
                value={roomId}
                options={roomOptions}
                placeholder="Select assigned room"
                disabled={!reservation}
                hasError={Boolean(fieldErrors.roomId || roomConflictWarning)}
                onChange={(next) => {
                  setRoomId(next);
                  clearFieldError("roomId");
                  setErrorBanner(null);
                }}
                onBlur={() => handleFieldBlur("roomId")}
              />
              {fieldErrors.roomId && fieldErrors.roomId !== roomConflictWarning ? (
                <p role="alert" className="font-supporting text-supporting-sm text-error">
                  {fieldErrors.roomId}
                </p>
              ) : null}
            </div>

            {roomConflictWarning ? (
              <div
                role="alert"
                className="md:col-span-2 flex items-start gap-2.5 px-gutter-md py-gutter-sm rounded-control border border-amber-300 bg-warning-container text-on-warning-container font-body text-body-md"
              >
                <svg
                  className="w-5 h-5 shrink-0 mt-0.5 text-amber-700"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                  <path d="M12 9v4" />
                  <path d="M12 17h.01" />
                </svg>
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-label-md">
                    {"Room Unavailable for Selected Dates"}
                  </span>
                  <span className="font-supporting text-supporting-sm">
                    {roomConflictWarning}
                  </span>
                </div>
              </div>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-adults"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Adults"}
              </label>
              <SmartSelect
                id="res-adults"
                ariaLabel="Adults"
                value={adults}
                options={ADULT_OPTIONS}
                disabled={!reservation}
                onChange={setAdults}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-children"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Children"}
              </label>
              <SmartSelect
                id="res-children"
                ariaLabel="Children"
                value={children}
                options={CHILDREN_OPTIONS}
                disabled={!reservation}
                onChange={setChildren}
              />
            </div>
          </div>
        </section>

        {/* Section 2: Guest Information (matches Walk-In Booking) */}
        <section className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-lg">
          <div className="pb-gutter-md border-b border-border">
            <h2
              data-design-text-token="section-heading"
              className="font-section text-section-heading text-on-surface"
            >
              {"Guest Information"}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-guest"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Full Name"} <span className="text-error">*</span>
              </label>
              <input
                id="res-guest"
                type="text"
                disabled={!reservation}
                placeholder="Enter guest full name"
                value={guestName}
                onChange={(e) => {
                  setGuestName(e.target.value);
                  clearFieldError("guestName");
                }}
                onBlur={() => handleFieldBlur("guestName")}
                className={inputClass(Boolean(fieldErrors.guestName))}
              />
              {fieldErrors.guestName ? (
                <p role="alert" className="font-supporting text-supporting-sm text-error">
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
                {"Mobile Number"} {reservation?.walkInId ? <span className="text-error">*</span> : null}
              </label>
              <PhoneInput
                id="res-phone"
                disabled={!reservation}
                countryCode={guestCountryCode}
                nationalNumber={guestPhone}
                hasError={Boolean(fieldErrors.guestPhone)}
                onPhoneChange={(nextCode, nextNumber) => {
                  setGuestCountryCode(nextCode);
                  setGuestPhone(nextNumber);
                  clearFieldError("guestPhone");
                }}
                onBlur={() => handleFieldBlur("guestPhone")}
              />
              {fieldErrors.guestPhone ? (
                <p role="alert" className="font-supporting text-supporting-sm text-error">
                  {fieldErrors.guestPhone}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-email"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Email Address"}
              </label>
              <input
                id="res-email"
                type="email"
                disabled={!reservation}
                placeholder="Enter email address (guest@domain.com)"
                value={guestEmail}
                onChange={(e) => {
                  setGuestEmail(e.target.value);
                  clearFieldError("guestEmail");
                }}
                onBlur={() => handleFieldBlur("guestEmail")}
                className={inputClass(Boolean(fieldErrors.guestEmail))}
              />
              {fieldErrors.guestEmail ? (
                <p role="alert" className="font-supporting text-supporting-sm text-error">
                  {fieldErrors.guestEmail}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="res-id-type"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"ID Proof Type"}
              </label>
              <SmartSelect
                id="res-id-type"
                ariaLabel="ID Proof Type"
                value={idProofType}
                options={ID_PROOF_OPTIONS}
                placeholder="Select ID proof type"
                disabled={!reservation}
                onChange={setIdProofType}
              />
            </div>

            <div className="flex flex-col gap-1.5 md:col-span-2">
              <label
                htmlFor="res-special-requests"
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface"
              >
                {"Special Requests / Notes"}
              </label>
              <textarea
                id="res-special-requests"
                rows={2}
                disabled={!reservation}
                placeholder="Enter special requests or notes (early check-in, extra pillow...)"
                value={specialRequests}
                onChange={(e) => setSpecialRequests(e.target.value)}
                className="p-gutter-md rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>
        </section>

        {/* Section 3: Payment Category & GST */}
        <section className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-lg">
          <div className="pb-gutter-md border-b border-border">
            <h2
              data-design-text-token="section-heading"
              className="font-section text-section-heading text-on-surface"
            >
              {"Payment Category & GST"}
            </h2>
          </div>
          <PaymentCategoryFields
            idPrefix="edit-res"
            paymentCategory={paymentCategory}
            gstApplicable={gstApplicable}
            taxExemptionReason={taxExemptionReason}
            disabled={!reservation}
            onPaymentCategoryChange={setPaymentCategory}
            onGstApplicableChange={setGstApplicable}
            onTaxExemptionReasonChange={setTaxExemptionReason}
          />
        </section>
      </form>
      )}

      {toast ? (
        <Toast
          message={toast.message}
          variant={toast.isError ? "error" : "success"}
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </main>
  );
}
