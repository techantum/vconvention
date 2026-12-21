"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";4
import { PhoneInput } from "@/components/ui/phone-input";
import { PaymentCategoryFields } from "@/components/ui/payment-category-fields";
import { type PaymentCategory } from "@/lib/payments/payment-tax";
import { Select } from "@/components/ui/select";
import { Toast } from "@/components/ui/toast";
import { formatPhoneValue, validateNationalMobile } from "@/lib/utils/phone";
import {
  formatIdNumberInput,
  validateIdNumberForType,
} from "@/lib/validations/guests";
import {
  isValidGuestEmail,
  isValidGuestName,
  parseCurrencyAmount,
  type WalkInActionMode,
  type WalkInPaymentMode,
} from "@/lib/validations/walk-in-bookings";

type IdProofOption = {
  id: string;
  label: string;
  value: string;
};

const DEFAULT_ID_PROOF_OPTIONS: IdProofOption[] = [
  { id: "default-aadhaar", label: "Aadhaar Card", value: "aadhaar" },
  { id: "default-passport", label: "Passport", value: "passport" },
  { id: "default-dl", label: "Driving License", value: "dl" },
];
import {
  loadRoomInventory,
  saveRoomInventory,
  type RoomRecord,
} from "../room-inventory/room-inventory-data";

type LiveOtaHoldDto = {
  id: string;
  hotelId: string;
  roomCategoryId: string | null;
  roomCategoryName: string | null;
  channelName: string;
  externalBookingId: string;
  hotelBookingId: string | null;
  guestName: string;
  checkInDate: string;
  checkOutDate: string;
  bookingStatus: "new" | "modified" | "cancelled";
  createdAt: string;
};

type HotelOptionDto = {
  id: string;
  name: string;
  code: string;
  checkInTime: string | null;
  checkOutTime: string | null;
};

type CategoryOptionDto = {
  id: string;
  hotelId: string;
  name: string;
  code: string;
  baseRate: number;
  nightlyRate: number;
  extraAdultCharge: number;
  maxAdults: number;
  maxChildren: number;
};

type AvailableRoomDto = {
  id: string;
  hotelId: string;
  categoryId: string;
  categoryName: string;
  roomNumber: string;
  floor: string;
  location?: string | null;
  description?: string | null;
  status: string;
  fromInventory?: boolean;
};

type WalkInWorkspaceResponse = {
  hotels: HotelOptionDto[];
  selectedHotelId: string | null;
  startDate: string;
  endDate: string;
  categories: CategoryOptionDto[];
  availableRooms: AvailableRoomDto[];
  unavailableRoomNumbers: string[];
};

type WalkInCreatedResponse = {
  booking: {
    id: string;
    bookingCode: string;
    bookingStatus: string;
  };
  roomNumber: string;
};

type WalkInFieldName =
  | "hotelId"
  | "checkInDate"
  | "checkOutDate"
  | "categoryId"
  | "roomId"
  | "adults"
  | "children"
  | "guestName"
  | "guestPhone"
  | "guestEmail"
  | "idProofType"
  | "idNumber"
  | "paymentMode"
  | "taxExemptionReason"
  | "advanceAmount";

type DropdownKey =
  | "hotel"
  | "category"
  | "room"
  | "adults"
  | "children"
  | "idType"
  | "paymentMode";

class ApiRequestError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function apiJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "same-origin",
    cache: "no-store",
    ...options,
  });
  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    data?: T;
    error?: { code?: string; message?: string; details?: Array<{ path?: string; message?: string }> };
  };
  if (!res.ok || !body?.ok || body.data === undefined) {
    let errMsg = body?.error?.message || "Request failed";
    if (Array.isArray(body?.error?.details) && body.error.details.length > 0) {
      errMsg = body.error.details[0]?.message || errMsg;
    }
    throw new ApiRequestError(errMsg, res.status, body?.error?.code);
  }
  return body.data;
}

const MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parseIsoDayMs(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const ms = Date.UTC(y, m - 1, d);
  const dt = new Date(ms);
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return null;
  }
  return ms;
}

function addDaysToIso(isoDate: string, days: number): string {
  const ms = parseIsoDayMs(isoDate);
  if (ms === null) return isoDate;
  const dt = new Date(ms + days * 86_400_000);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function calculateNights(checkInDate: string, checkOutDate: string): number {
  const startMs = parseIsoDayMs(checkInDate);
  const endMs = parseIsoDayMs(checkOutDate);
  if (startMs === null || endMs === null || endMs <= startMs) return 0;
  return Math.round((endMs - startMs) / 86_400_000);
}

function formatStayRangeLabel(checkInDate: string, checkOutDate: string): string {
  const startMs = parseIsoDayMs(checkInDate);
  const endMs = parseIsoDayMs(checkOutDate);
  if (startMs === null || endMs === null || endMs <= startMs) return "Select dates";
  const nights = Math.round((endMs - startMs) / 86_400_000);
  const startDt = new Date(startMs);
  const endDt = new Date(endMs);
  const sDay = String(startDt.getUTCDate()).padStart(2, "0");
  const sMon = MONTH_ABBR[startDt.getUTCMonth()] ?? "";
  const eDay = String(endDt.getUTCDate()).padStart(2, "0");
  const eMon = MONTH_ABBR[endDt.getUTCMonth()] ?? "";
  const nightLabel = nights === 1 ? "Night" : "Nights";
  if (sMon === eMon) {
    return `${nights} ${nightLabel} (${sDay}–${eDay} ${sMon})`;
  }
  return `${nights} ${nightLabel} (${sDay} ${sMon}–${eDay} ${eMon})`;
}

function formatInr(amount: number): string {
  if (!Number.isFinite(amount)) return "0.00";
  const rounded = Math.round(amount * 100) / 100;
  return rounded.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fieldClass(base: string, hasError: boolean): string {
  return `${base} ${hasError
      ? "border-error focus:border-error focus:ring-2 focus:ring-error/20"
      : "border-border focus:border-primary focus:ring-2 focus:ring-primary/20"
    }`;
}

function renderFieldError(message?: string, id?: string) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      data-design-text-token="supporting-sm"
      className="font-supporting text-supporting-sm text-on-error-container"
    >
      {message}
    </p>
  );
}

function SelectChevron({ isOpen }: { isOpen: boolean }) {
  return (
    <svg
      className={`w-4 h-4 text-on-surface-muted pointer-events-none absolute right-gutter-md top-1/2 -translate-y-1/2 transition-transform duration-state-change ${isOpen ? "rotate-180" : ""
        }`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function mergeInventoryAvailableRooms(
  dbRooms: AvailableRoomDto[],
  unavailableRoomNumbers: string[],
  inventoryRooms: RoomRecord[],
  categories: CategoryOptionDto[],
  selectedHotel: HotelOptionDto | null,
  checkInDate: string,
  checkOutDate: string,
): AvailableRoomDto[] {
  const unavailableSet = new Set(unavailableRoomNumbers.map((n) => n.trim().toLowerCase()));
  const byRoomNumber = new Map<string, AvailableRoomDto>();

  for (const room of dbRooms) {
    byRoomNumber.set(room.roomNumber.trim().toLowerCase(), room);
  }

  const isDefaultVConvention =
    selectedHotel !== null &&
    (selectedHotel.code === "VCH-DEMO" ||
      selectedHotel.name.toLowerCase().replace(/[^a-z0-9]/g, "").includes("vconvention"));

  for (const invRoom of inventoryRooms) {
    if (invRoom.status !== "Available") continue;

    // Scope inventory room cleanly to selected hotel
    if (invRoom.hotelId && selectedHotel && invRoom.hotelId !== selectedHotel.id) continue;
    if (!invRoom.hotelId && invRoom.hotelCode && selectedHotel && invRoom.hotelCode !== selectedHotel.code) {
      if (!isDefaultVConvention) continue;
    }
    if (!invRoom.hotelId && !invRoom.hotelCode && !isDefaultVConvention) continue;

    // Exclude if Room Inventory has an active block overlapping the selected stay
    const hasActiveBlock =
      checkInDate &&
      checkOutDate &&
      checkOutDate > checkInDate &&
      invRoom.blocks.some(
        (b) =>
          b.status === "Active" &&
          b.startDate < checkOutDate &&
          checkInDate <= b.endDate,
      );
    if (hasActiveBlock) continue;

    const normalizedNum = invRoom.roomNumber.trim().toLowerCase();
    if (unavailableSet.has(normalizedNum)) continue;
    if (byRoomNumber.has(normalizedNum)) continue;

    const matchedCategory = categories.find(
      (c) => c.name.trim().toLowerCase() === invRoom.category.trim().toLowerCase(),
    );
    if (!matchedCategory) continue;

    byRoomNumber.set(normalizedNum, {
      id: invRoom.id,
      hotelId: selectedHotel?.id ?? matchedCategory.hotelId,
      categoryId: matchedCategory.id,
      categoryName: matchedCategory.name,
      roomNumber: invRoom.roomNumber,
      floor: invRoom.floor,
      location: invRoom.location,
      description: invRoom.description,
      status: "available",
      fromInventory: true,
    });
  }

  return Array.from(byRoomNumber.values()).sort((a, b) =>
    a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true }),
  );
}

const INPUT_BASE_CLASS =
  "h-10 px-gutter-md rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border font-body text-body-md focus:outline-none";
const SELECT_BASE_CLASS =
  "appearance-none w-full h-10 pl-gutter-md pr-10 rounded-control bg-surface-card text-on-surface border font-body text-body-md focus:outline-none cursor-pointer";

export function WalkInBookingContent() {
  const router = useRouter();

  const [hotels, setHotels] = useState<HotelOptionDto[]>([]);
  const [categories, setCategories] = useState<CategoryOptionDto[]>([]);
  const [availableRooms, setAvailableRooms] = useState<AvailableRoomDto[]>([]);
  const [loaded, setLoaded] = useState(false);

  const [defaultHotelId, setDefaultHotelId] = useState("");

  const [hotelId, setHotelId] = useState("");
  const [checkInDate, setCheckInDate] = useState("");
  const [checkOutDate, setCheckOutDate] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [roomId, setRoomId] = useState("");
  const [adults, setAdults] = useState("");
  const [children, setChildren] = useState("");

  const [guestName, setGuestName] = useState("");
  const [additionalGuestNames, setAdditionalGuestNames] = useState<string[]>([]);
  const [guestCountryCode, setGuestCountryCode] = useState("+91");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [idProofType, setIdProofType] = useState("");
  const [idNumber, setIdNumber] = useState("");
  const [idProofOptions, setIdProofOptions] = useState<IdProofOption[]>(DEFAULT_ID_PROOF_OPTIONS);
  const [specialRequests, setSpecialRequests] = useState("");

  const [paymentMode, setPaymentMode] = useState<"" | WalkInPaymentMode>("");
  const [paymentCategory, setPaymentCategory] = useState<PaymentCategory>("online");
  const [taxExemptionReason, setTaxExemptionReason] = useState("");
  const [advanceAmount, setAdvanceAmount] = useState("0");
  const [advanceEdited, setAdvanceEdited] = useState(false);
  const [gstTaxPercentage, setGstTaxPercentage] = useState(12);
  const [applyGst, setApplyGst] = useState(true);

  const [openDropdown, setOpenDropdown] = useState<DropdownKey | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<WalkInFieldName, string>>>({});
  const [submittingAction, setSubmittingAction] = useState<WalkInActionMode | null>(null);
  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);
  const [selectionOtaHolds, setSelectionOtaHolds] = useState<LiveOtaHoldDto[]>([]);
  const [peakSelectionOtaHolds, setPeakSelectionOtaHolds] = useState(0);
  const [totalHotelOtaHolds, setTotalHotelOtaHolds] = useState(0);
  const [recentOtaAlert, setRecentOtaAlert] = useState<LiveOtaHoldDto | null>(null);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAutoFilledGuestRef = useRef<{
    phone: string;
    name: string;
    email: string;
    idProofType: string;
    idNumber: string;
  } | null>(null);
  const seenOtaHoldIdsRef = useRef<Set<string>>(new Set());
  const otaWatchHotelRef = useRef<string>("");
  const hotelRef = useRef<HTMLSelectElement>(null);
  const categoryRef = useRef<HTMLSelectElement>(null);
  const roomRef = useRef<HTMLSelectElement>(null);
  const adultsRef = useRef<HTMLSelectElement>(null);
  const childrenRef = useRef<HTMLSelectElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const idTypeRef = useRef<HTMLSelectElement>(null);
  const paymentModeRef = useRef<HTMLSelectElement>(null);
  const advanceRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((message: string, isError = false) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, isError });
    toastTimerRef.current = setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void apiJson<{ options: Array<{ id: string; label: string; value: string }> }>(
      "/api/dropdown-settings?key=id_proof_type&activeOnly=true",
    )
      .then((res) => {
        if (cancelled || !Array.isArray(res.options) || res.options.length === 0) return;
        const seen = new Set<string>();
        const unique: IdProofOption[] = [];
        for (const opt of res.options) {
          const norm = opt.value.trim().toLowerCase();
          if (!norm || seen.has(norm)) continue;
          seen.add(norm);
          unique.push({ id: opt.id, label: opt.label, value: opt.value });
        }
        if (unique.length > 0) {
          setIdProofOptions(unique);
        }
      })
      .catch(() => {
        // Keep default ID proof options if dropdown settings fetch fails
      });
    void apiJson<{ settings?: { gstTaxPercentage?: number } }>("/api/gst-settings")
      .then((res) => {
        const pct = res.settings?.gstTaxPercentage;
        if (!cancelled && typeof pct === "number" && Number.isFinite(pct) && pct >= 0 && pct <= 100) {
          setGstTaxPercentage(pct);
        }
      })
      .catch(() => {
        // Keep default 12% GST if settings fetch fails
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (validateNationalMobile(guestCountryCode, guestPhone) !== null) {
      return;
    }

    const fullPhone = formatPhoneValue(guestCountryCode, guestPhone);
    const controller = new AbortController();
    const params = new URLSearchParams({ phone: fullPhone });
    if (hotelId) {
      params.set("hotelId", hotelId);
    }

    void apiJson<{
      found: boolean;
      guest: {
        guestName: string;
        guestPhone: string;
        guestEmail: string;
        idProofType: string;
        idNumber?: string | null;
      } | null;
    }>(`/api/walk-in-bookings/guest-lookup?${params.toString()}`, {
      signal: controller.signal,
    })
      .then((result) => {
        if (controller.signal.aborted) return;
        if (!result.found || !result.guest) {
          return;
        }
        const matched = result.guest;
        const previousAuto = lastAutoFilledGuestRef.current;

        const normalizedMatchedProof = (matched.idProofType ?? "").trim().toLowerCase();
        const resolvedProofOption = idProofOptions.find(
          (opt) =>
            opt.value.trim().toLowerCase() === normalizedMatchedProof ||
            opt.label.trim().toLowerCase() === normalizedMatchedProof,
        );
        const resolvedIdProofType =
          resolvedProofOption?.value ?? (matched.idProofType?.trim() || "");

        setGuestName((prev) =>
          !prev.trim() || prev === previousAuto?.name ? matched.guestName : prev,
        );
        setGuestEmail((prev) =>
          !prev.trim() || prev === previousAuto?.email ? matched.guestEmail : prev,
        );
        const resolvedIdNumber = matched.idNumber?.trim() || "";
        if (resolvedIdProofType) {
          setIdProofType((prev) =>
            !prev.trim() || prev === previousAuto?.idProofType ? resolvedIdProofType : prev,
          );
        }
        if (resolvedIdNumber) {
          setIdNumber((prev) =>
            !prev.trim() || prev === previousAuto?.idNumber ? resolvedIdNumber : prev,
          );
        }
        setFieldErrors((prev) => {
          if (!prev.guestName && !prev.guestEmail && !prev.idProofType && !prev.idNumber) {
            return prev;
          }
          const next = { ...prev };
          delete next.guestName;
          delete next.guestEmail;
          delete next.idProofType;
          delete next.idNumber;
          return next;
        });

        lastAutoFilledGuestRef.current = {
          phone: fullPhone,
          name: matched.guestName,
          email: matched.guestEmail,
          idProofType: resolvedIdProofType,
          idNumber: resolvedIdNumber,
        };
      })
      .catch(() => {
        // Ignore abort/network errors during background guest lookup
      });

    return () => controller.abort();
  }, [guestCountryCode, guestPhone, hotelId]);

  const clearFieldError = useCallback((field: WalkInFieldName) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }, []);

  const applyWorkspaceSelections = useCallback(
    (
      data: WalkInWorkspaceResponse,
      preferredCategoryId?: string,
      preferredRoomId?: string,
      isInitialLoad = false,
      preserveDates = false,
    ) => {
      const nextHotels = data.hotels ?? [];
      const nextCategories = data.categories ?? [];
      const resolvedHotelId = data.selectedHotelId ?? nextHotels[0]?.id ?? "";
      const activeHotel = nextHotels.find((h) => h.id === resolvedHotelId) ?? null;

      const mergedRooms = mergeInventoryAvailableRooms(
        data.availableRooms ?? [],
        data.unavailableRoomNumbers ?? [],
        loadRoomInventory(),
        nextCategories,
        activeHotel,
        preserveDates ? data.startDate : "",
        preserveDates ? data.endDate : "",
      );

      setHotels(nextHotels);
      setCategories(nextCategories);
      setAvailableRooms(mergedRooms);
      setHotelId(resolvedHotelId);

      if (isInitialLoad) {
        setDefaultHotelId(resolvedHotelId);
      }

      if (preferredCategoryId) {
        const matchedCat = nextCategories.find((c) => c.id === preferredCategoryId) ?? null;
        setCategoryId(matchedCat?.id ?? "");
        const roomsInCat = matchedCat
          ? mergedRooms.filter((r) => r.categoryId === matchedCat.id)
          : [];
        const matchedRoom =
          (preferredRoomId && roomsInCat.find((r) => r.id === preferredRoomId)) || null;
        setRoomId(matchedRoom?.id ?? "");
      } else {
        setCategoryId("");
        setRoomId("");
      }

      setLoaded(true);
    },
    [],
  );

  const loadWorkspace = useCallback(
    async (
      params?: { hotelId?: string; startDate?: string; endDate?: string },
      preferredCategoryId?: string,
      preferredRoomId?: string,
      isInitialLoad = false,
    ) => {
      const qs = new URLSearchParams();
      if (params?.hotelId) qs.set("hotelId", params.hotelId);
      if (params?.startDate) qs.set("startDate", params.startDate);
      if (params?.endDate) qs.set("endDate", params.endDate);
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      const data = await apiJson<WalkInWorkspaceResponse>(`/api/walk-in-bookings${suffix}`);
      applyWorkspaceSelections(
        data,
        preferredCategoryId,
        preferredRoomId,
        isInitialLoad,
        Boolean(params?.startDate && params?.endDate),
      );
    },
    [applyWorkspaceSelections],
  );

  useEffect(() => {
    let active = true;
    const urlParams = new URLSearchParams(window.location.search);
    const prefillHotelId = urlParams.get("hotelId") || undefined;
    const prefillCategoryId = urlParams.get("categoryId") || undefined;
    const prefillRoomId = urlParams.get("roomId") || undefined;
    const prefillCheckIn = urlParams.get("checkInDate") || undefined;
    const prefillCheckOut = urlParams.get("checkOutDate") || undefined;

    void Promise.resolve()
      .then(() => {
        if (!active) return undefined;
        if (prefillCheckIn && prefillCheckOut && prefillCheckOut > prefillCheckIn) {
          setCheckInDate(prefillCheckIn);
          setCheckOutDate(prefillCheckOut);
        }
        return loadWorkspace(
          prefillHotelId || (prefillCheckIn && prefillCheckOut)
            ? {
                hotelId: prefillHotelId,
                startDate: prefillCheckIn && prefillCheckOut ? prefillCheckIn : undefined,
                endDate: prefillCheckIn && prefillCheckOut ? prefillCheckOut : undefined,
              }
            : undefined,
          prefillCategoryId,
          prefillRoomId,
          true,
        );
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof ApiRequestError && err.status === 401) {
          router.replace("/login");
          return;
        }
        const message = err instanceof Error ? err.message : "Failed to load walk-in booking workspace.";
        showToast(message, true);
        setLoaded(true);
      });

    return () => {
      active = false;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [loadWorkspace, router, showToast]);

  const selectedHotel = useMemo(
    () => hotels.find((h) => h.id === hotelId) ?? null,
    [hotels, hotelId],
  );

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === categoryId) ?? null,
    [categories, categoryId],
  );

  const roomsForSelectedCategory = useMemo(
    () => availableRooms.filter((r) => r.categoryId === categoryId),
    [availableRooms, categoryId],
  );

  const selectedRoom = useMemo(
    () => roomsForSelectedCategory.find((r) => r.id === roomId) ?? null,
    [roomsForSelectedCategory, roomId],
  );

  // Live 1-second OTA booking monitor for the selected hotel, category & dates
  useEffect(() => {
    if (!hotelId) return;

    if (otaWatchHotelRef.current !== hotelId) {
      otaWatchHotelRef.current = hotelId;
      seenOtaHoldIdsRef.current = new Set();
    }

    let active = true;
    let inFlight = false;
    let initializedForHotel = seenOtaHoldIdsRef.current.size > 0;

    async function pollLiveOtaHolds() {
      if (!active || inFlight) return;
      if (typeof document !== "undefined" && document.hidden) return;
      inFlight = true;
      try {
        const params = new URLSearchParams({ hotelId });
        if (categoryId) params.set("categoryId", categoryId);
        if (checkInDate) params.set("checkInDate", checkInDate);
        if (checkOutDate) params.set("checkOutDate", checkOutDate);

        const res = await fetch(`/api/ota/live-holds?${params.toString()}`, {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!res.ok || !active) return;
        const json = (await res.json()) as {
          ok?: boolean;
          data?: {
            totalUnassignedHolds?: number;
            holds?: LiveOtaHoldDto[];
            selectionHolds?: LiveOtaHoldDto[];
            peakNightlyHoldsForSelection?: number;
          };
        };
        if (!active || !json.ok || !json.data) return;

        const allHolds = json.data.holds ?? [];
        const selHolds = json.data.selectionHolds ?? [];
        const peak = json.data.peakNightlyHoldsForSelection ?? 0;

        setTotalHotelOtaHolds(json.data.totalUnassignedHolds ?? allHolds.length);
        setSelectionOtaHolds(selHolds);
        setPeakSelectionOtaHolds(peak);

        if (!initializedForHotel) {
          seenOtaHoldIdsRef.current = new Set(allHolds.map((h) => h.id));
          initializedForHotel = true;
        } else {
          const newlyArrived = allHolds.filter((h) => !seenOtaHoldIdsRef.current.has(h.id));
          if (newlyArrived.length > 0) {
            for (const h of newlyArrived) {
              seenOtaHoldIdsRef.current.add(h.id);
            }
            const latest = newlyArrived[0]!;
            setRecentOtaAlert(latest);
            showToast(
              `Live OTA Alert: ${latest.channelName} just booked ${latest.roomCategoryName ?? "a room"} (${latest.checkInDate} → ${latest.checkOutDate}).`,
              true,
            );
          }
        }
      } catch {
        // Silent retry on next 1s tick
      } finally {
        inFlight = false;
      }
    }

    void pollLiveOtaHolds();
    const timer = setInterval(() => {
      void pollLiveOtaHolds();
    }, 1000);

    const handleVisibility = () => {
      if (!document.hidden) void pollLiveOtaHolds();
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [hotelId, categoryId, checkInDate, checkOutDate, showToast]);

  const adultOptions = useMemo(() => {
    const max = Math.max(1, selectedCategory?.maxAdults ?? 3);
    return Array.from({ length: max }, (_, idx) => idx + 1);
  }, [selectedCategory]);

  const childOptions = useMemo(() => {
    const max = Math.max(0, selectedCategory?.maxChildren ?? 2);
    return Array.from({ length: max }, (_, idx) => idx + 1);
  }, [selectedCategory]);

  const maxGuestCapacity = Math.max(
    1,
    (selectedCategory?.maxAdults ?? 2) + (selectedCategory?.maxChildren ?? 0),
  );
  const maxAdditionalGuests = Math.max(0, maxGuestCapacity - 1);
  const visibleAdditionalGuests = additionalGuestNames.slice(0, maxAdditionalGuests);

  const nights = useMemo(
    () => calculateNights(checkInDate, checkOutDate),
    [checkInDate, checkOutDate],
  );
  const baseNightlyRate = selectedCategory ? Number(selectedCategory.nightlyRate) : 0;
  const extraAdultCharge = selectedCategory ? Number(selectedCategory.extraAdultCharge ?? 0) : 0;
  const parsedAdults = Number.parseInt(adults, 10);
  const adultCountNum = Number.isFinite(parsedAdults) && parsedAdults >= 1 ? parsedAdults : 1;
  const extraAdultsCount = Math.max(0, adultCountNum - 2);
  const nightlyRate = selectedCategory
    ? Math.round((baseNightlyRate + extraAdultsCount * extraAdultCharge) * 100) / 100
    : 0;

  const billableNights = nights > 0 ? nights : selectedCategory ? 1 : 0;

  const roomTariff = useMemo(
    () => Math.round(nightlyRate * billableNights * 100) / 100,
    [nightlyRate, billableNights],
  );
  const gstAmount = useMemo(
    () =>
      applyGst
        ? Math.round(roomTariff * (gstTaxPercentage / 100) * 100) / 100
        : 0,
    [applyGst, roomTariff, gstTaxPercentage],
  );
  const totalPayable = useMemo(
    () => Math.round((roomTariff + gstAmount) * 100) / 100,
    [roomTariff, gstAmount],
  );

  const displayAdvanceValue = useMemo(() => {
    if (advanceEdited) return advanceAmount;
    if (paymentMode === "later" || totalPayable <= 0) return "0";
    return formatInr(totalPayable);
  }, [advanceEdited, advanceAmount, paymentMode, totalPayable]);

  function selectHandlers(key: DropdownKey) {
    return {
      "aria-expanded": openDropdown === key,
      onMouseDown: () => setOpenDropdown((prev) => (prev === key ? null : key)),
      onKeyDown: (e: React.KeyboardEvent<HTMLSelectElement>) => {
        if (["ArrowDown", "ArrowUp", " ", "Enter"].includes(e.key)) setOpenDropdown(key);
        else if (e.key === "Escape" || e.key === "Tab") setOpenDropdown(null);
      },
      onBlur: () => setOpenDropdown(null),
    };
  }

  async function handleHotelChange(nextHotelId: string) {
    setOpenDropdown(null);
    clearFieldError("hotelId");
    clearFieldError("categoryId");
    clearFieldError("roomId");
    setHotelId(nextHotelId);
    if (paymentMode !== "later") setAdvanceEdited(false);
    try {
      await loadWorkspace({
        hotelId: nextHotelId,
        startDate: checkInDate || undefined,
        endDate: checkOutDate || undefined,
      });
    } catch (err: unknown) {
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/login");
        return;
      }
      showToast(err instanceof Error ? err.message : "Failed to load property details.", true);
    }
  }

  async function handleDateChange(field: "checkInDate" | "checkOutDate", nextValue: string) {
    clearFieldError("checkInDate");
    clearFieldError("checkOutDate");
    clearFieldError("roomId");

    const nextStart = field === "checkInDate" ? nextValue : checkInDate;
    let nextEnd = field === "checkOutDate" ? nextValue : checkOutDate;

    if (field === "checkInDate" && nextValue && (!nextEnd || nextEnd <= nextValue)) {
      nextEnd = addDaysToIso(nextValue, 1);
    }
    if (field === "checkOutDate" && nextStart && nextValue && nextValue <= nextStart) {
      setCheckOutDate(nextValue);
      setFieldErrors((prev) => ({
        ...prev,
        checkOutDate: "Check-out date must be after check-in date.",
      }));
      return;
    }

    setCheckInDate(nextStart);
    setCheckOutDate(nextEnd);
    if (paymentMode !== "later") setAdvanceEdited(false);

    if (nextStart && nextEnd && nextEnd > nextStart && hotelId) {
      try {
        await loadWorkspace(
          { hotelId, startDate: nextStart, endDate: nextEnd },
          categoryId,
          roomId,
        );
      } catch (err: unknown) {
        if (err instanceof ApiRequestError && err.status === 401) {
          router.replace("/login");
          return;
        }
        showToast(err instanceof Error ? err.message : "Failed to refresh room availability.", true);
      }
    }
  }

  function handleCategoryChange(nextCategoryId: string) {
    setOpenDropdown(null);
    clearFieldError("categoryId");
    clearFieldError("roomId");
    setCategoryId(nextCategoryId);
    setRoomId("");
    if (paymentMode !== "later") setAdvanceEdited(false);

    const nextCat = categories.find((c) => c.id === nextCategoryId) ?? null;
    if (nextCat) {
      const currAdults = Number.parseInt(adults, 10);
      if (Number.isFinite(currAdults) && currAdults > nextCat.maxAdults) {
        setAdults(String(nextCat.maxAdults));
      }
      const currChildren = Number.parseInt(children, 10);
      if (Number.isFinite(currChildren) && currChildren > nextCat.maxChildren) {
        setChildren(nextCat.maxChildren > 0 ? String(nextCat.maxChildren) : "");
      }
    }
  }

  async function handleResetForm() {
    setOpenDropdown(null);
    setFieldErrors({});
    setToast(null);
    setCheckInDate("");
    setCheckOutDate("");
    setCategoryId("");
    setRoomId("");
    setAdults("");
    setChildren("");
    setGuestName("");
    setGuestCountryCode("+91");
    setGuestPhone("");
    setGuestEmail("");
    setIdProofType("");
    setIdNumber("");
    setSpecialRequests("");
    setPaymentMode("");
    setPaymentCategory("online");
    setApplyGst(true);
    setTaxExemptionReason("");
    setAdvanceAmount("0");
    setAdvanceEdited(false);

    const resetHotel = defaultHotelId || hotels[0]?.id || "";
    try {
      await loadWorkspace({
        hotelId: resetHotel || undefined,
      });
    } catch {
      // Quietly reset local fields even if refresh fails
    }
  }

  function validateForm(): { valid: boolean; parsedAdvance: number } {
    const nextErrors: Partial<Record<WalkInFieldName, string>> = {};
    let firstFocus: HTMLElement | null = null;
    const addErr = (field: WalkInFieldName, msg: string, el: HTMLElement | null) => {
      nextErrors[field] = msg;
      if (!firstFocus && el) firstFocus = el;
    };

    if (!hotelId) {
      addErr("hotelId", "Please select a hotel / organisation.", document.getElementById("hotel-select"));
    }
    if (!checkInDate) {
      addErr("checkInDate", "Check-in date is required.", document.getElementById("checkin-date"));
    }
    if (!checkOutDate) {
      addErr("checkOutDate", "Check-out date is required.", document.getElementById("checkout-date"));
    } else if (checkInDate && checkOutDate <= checkInDate) {
      addErr(
        "checkOutDate",
        "Check-out date must be after check-in date.",
        document.getElementById("checkout-date"),
      );
    }
    if (!categoryId) {
      addErr("categoryId", "Please select an active room category.", document.getElementById("room-category"));
    }
    if (!roomId) {
      addErr("roomId", "Please assign an available room for the selected dates.", document.getElementById("room-number"));
    }
    if (categoryId || roomId) {
      if (!adults) {
        addErr("adults", "Please select number of adults.", document.getElementById("adults-count"));
      }
    }

    const trimmedName = guestName.trim();
    if (!trimmedName) {
      addErr("guestName", "Guest full name is required.", nameRef.current);
    } else if (!isValidGuestName(trimmedName)) {
      addErr(
        "guestName",
        "Enter a valid full name (at least 2 letters, no numbers).",
        nameRef.current,
      );
    }

    const phoneErr = validateNationalMobile(guestCountryCode, guestPhone, {
      required: true,
      requiredMessage: "Mobile number is required.",
      invalidMessage: "Enter a valid mobile number",
    });
    if (phoneErr) {
      addErr("guestPhone", phoneErr, phoneRef.current);
    }

    const trimmedEmail = guestEmail.trim();
    if (trimmedEmail && !isValidGuestEmail(trimmedEmail)) {
      addErr(
        "guestEmail",
        "Enter a valid email",
        emailRef.current,
      );
    }

    if (!idProofType) {
      addErr("idProofType", "Please select an ID proof type.", document.getElementById("id-type"));
    } else if (idNumber.trim()) {
      const normalizedType = idProofType.trim().toLowerCase();
      if (normalizedType === "aadhaar" || normalizedType === "passport" || normalizedType === "dl") {
        const idErr = validateIdNumberForType(normalizedType, idNumber, true);
        if (idErr) {
          addErr("idNumber", idErr, document.getElementById("walkin-id-number"));
        }
      }
    }
    if (!paymentMode) {
      addErr("paymentMode", "Please select a payment mode.", document.getElementById("payment-mode"));
    }

    const parsedAdvance =
      displayAdvanceValue.trim() === "" ? 0 : parseCurrencyAmount(displayAdvanceValue);
    if (!Number.isFinite(parsedAdvance) || parsedAdvance < 0) {
      addErr(
        "advanceAmount",
        "Enter a valid advance amount (0 or greater).",
        advanceRef.current,
      );
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      const focusTarget = firstFocus as HTMLElement | null;
      if (focusTarget && typeof focusTarget.focus === "function") {
        focusTarget.scrollIntoView({ behavior: "smooth", block: "center" });
        focusTarget.focus({ preventScroll: true });
      }
      return { valid: false, parsedAdvance: 0 };
    }

    setFieldErrors({});
    return { valid: true, parsedAdvance: Math.round(parsedAdvance * 100) / 100 };
  }

  async function submitBooking(action: WalkInActionMode) {
    if (submittingAction) return;
    const { valid, parsedAdvance } = validateForm();
    if (!valid) return;

    setSubmittingAction(action);
    try {
      const result = await apiJson<WalkInCreatedResponse>("/api/walk-in-bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId,
          categoryId,
          roomId,
          inventoryRoom: selectedRoom?.fromInventory
            ? {
              roomNumber: selectedRoom.roomNumber,
              floor: selectedRoom.floor,
              location: selectedRoom.location ?? null,
              description: selectedRoom.description ?? null,
            }
            : null,
          checkInDate,
          checkOutDate,
          adults: Number.parseInt(adults, 10) || 1,
          children: Number.parseInt(children, 10) || 0,
          guestName: guestName.trim(),
          guestPhone: formatPhoneValue(guestCountryCode, guestPhone),
          guestEmail: guestEmail.trim(),
          idProofType,
          idNumber: idNumber.trim() || null,
          specialRequests: (() => {
            const extraNames = visibleAdditionalGuests.map((n) => n.trim()).filter(Boolean);
            const baseNotes = specialRequests.trim();
            if (extraNames.length === 0) return baseNotes || null;
            const guestNote = `Additional Guests: ${extraNames.join(", ")}`;
            return baseNotes ? `${baseNotes}\n${guestNote}` : guestNote;
          })(),
          paymentMode,
          paymentCategory,
          applyGst,
          taxExemptionReason: !applyGst ? taxExemptionReason.trim() || null : null,
          advanceAmount: parsedAdvance,
          action,
        }),
      });

      // Sync Room Inventory session storage if this room is tracked in Room Inventory
      try {
        const invRooms = loadRoomInventory();
        const nextStatus = action === "check_in" ? "Occupied" : "Reserved";
        let changed = false;
        const updatedInv = invRooms.map((r) => {
          if (r.roomNumber.trim().toLowerCase() !== result.roomNumber.trim().toLowerCase()) {
            return r;
          }
          changed = true;
          return {
            ...r,
            status: nextStatus as RoomRecord["status"],
            statusHistory: [
              {
                id: `hist-${Date.now()}`,
                previousStatus: r.status,
                newStatus: nextStatus as RoomRecord["status"],
                reason: `Walk-in booking ${result.booking.bookingCode}`,
                changedBy: "Front Desk Walk-In",
                changedAt: checkInDate,
              },
              ...r.statusHistory,
            ],
          };
        });
        if (changed) saveRoomInventory(updatedInv);
      } catch {
        // Ignore session storage errors
      }

      const msg =
        action === "check_in"
          ? `Walk-in checked in (${result.booking.bookingCode}) — Room ${result.roomNumber}.`
          : `Reservation confirmed (${result.booking.bookingCode}) — Room ${result.roomNumber}.`;

      setCheckInDate("");
      setCheckOutDate("");
      setCategoryId("");
      setRoomId("");
      setAdults("");
      setChildren("");
      setGuestName("");
      setAdditionalGuestNames([]);
      setGuestCountryCode("+91");
      setGuestPhone("");
      setGuestEmail("");
      lastAutoFilledGuestRef.current = null;
      setIdProofType("");
      setIdNumber("");
      setSpecialRequests("");
      setPaymentMode("");
      setPaymentCategory("online");
      setApplyGst(true);
      setTaxExemptionReason("");
      setAdvanceAmount("0");
      setAdvanceEdited(false);
      setFieldErrors({});
      setSubmittingAction(null);
      showToast(msg);

      void loadWorkspace({
        hotelId: hotelId || undefined,
        startDate: checkInDate || undefined,
        endDate: checkOutDate || undefined,
      }).catch(() => undefined);
    } catch (err: unknown) {
      if (err instanceof ApiRequestError && err.status === 401) {
        router.replace("/login");
        return;
      }
      const message = err instanceof Error ? err.message : "Failed to save walk-in booking.";
      if (err instanceof ApiRequestError && err.code === "CATEGORY_OTA_HOLD_CONFLICT") {
        setFieldErrors({ categoryId: message });
        const categoryEl = document.getElementById("room-category");
        if (categoryEl) {
          categoryEl.scrollIntoView({ behavior: "smooth", block: "center" });
          categoryEl.focus({ preventScroll: true });
        }
        showToast(message, true);
        return;
      }
      if (
        err instanceof ApiRequestError &&
        (err.code === "OVERLAPPING_ALLOCATION" ||
          err.code === "ROOM_BLOCKED" ||
          err.code === "ROOM_INACTIVE")
      ) {
        setFieldErrors({ roomId: message });
        const roomEl = document.getElementById("room-number");
        if (roomEl) {
          roomEl.scrollIntoView({ behavior: "smooth", block: "center" });
          roomEl.focus({ preventScroll: true });
        }
        showToast(message, true);
        return;
      }
      showToast(message, true);
    } finally {
      setSubmittingAction(null);
    }
  }

  return (
    <main className="flex-1 p-gutter-xl flex flex-col gap-gutter-xl">
      <div className="sticky top-16 z-10 -mx-gutter-xl -mt-gutter-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md border-b border-border bg-surface/95 px-gutter-xl py-gutter-md backdrop-blur-sm">
        <div className="flex flex-col gap-gutter-xs">
          <h1
            data-design-text-token="page-title"
            className="font-title text-page-title text-on-surface"
          >
            Walk-In Booking
          </h1>
          <p
            data-design-text-token="body-md"
            className="font-body text-body-md text-on-surface-muted"
          >
            Create an instant front-desk reservation and assign an available room.
          </p>
        </div>
      </div>

      <form
        id="walkin-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submitBooking("check_in");
        }}
        className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start"
      >
        <div className="lg:col-span-8 flex flex-col gap-gutter-lg">
          <section className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-lg">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-gutter-md">
              <h2
                data-design-text-token="section-heading"
                className="font-section text-section-heading text-on-surface"
              >
                Stay &amp; Room Selection
              </h2>
              <span
                title="Checks live OTA reservations every 1 second to prevent clashes with front-desk bookings"
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800"
              >
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                Live OTA Watch (1s)
                {totalHotelOtaHolds > 0 ? ` · ${totalHotelOtaHolds} pending` : ""}
              </span>
            </header>

            {peakSelectionOtaHolds > 0 ? (
              <div
                role="alert"
                className={`rounded-control border px-4 py-3 text-sm ${
                  roomsForSelectedCategory.length <= peakSelectionOtaHolds
                    ? "border-rose-300 bg-rose-50 text-rose-900"
                    : "border-amber-300 bg-amber-50 text-amber-950"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <p className="font-semibold">
                      {roomsForSelectedCategory.length <= peakSelectionOtaHolds
                        ? `OTA Booking Conflict Alert — 0 sellable rooms left in ${selectedCategory?.name ?? "this category"}`
                        : `Live OTA Booking Alert — ${peakSelectionOtaHolds} pending OTA hold(s) in ${selectedCategory?.name ?? "this category"}`}
                    </p>
                    <p className="text-xs opacity-90">
                      {selectionOtaHolds
                        .slice(0, 2)
                        .map(
                          (h) =>
                            `${h.channelName} (${h.externalBookingId}, ${h.checkInDate} → ${h.checkOutDate})`,
                        )
                        .join(" • ")}
                      {selectionOtaHolds.length > 2
                        ? ` +${selectionOtaHolds.length - 2} more`
                        : ""}
                      {" — "}
                      {roomsForSelectedCategory.length <= peakSelectionOtaHolds
                        ? "Assign or cancel the pending OTA reservation before booking a walk-in here."
                        : `${Math.max(0, roomsForSelectedCategory.length - peakSelectionOtaHolds)} room(s) still available for walk-in.`}
                    </p>
                  </div>
                  <Link
                    href="/dashboard/ota-reservations"
                    className="shrink-0 text-xs font-semibold underline"
                  >
                    View OTA Reservations →
                  </Link>
                </div>
              </div>
            ) : recentOtaAlert ? (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950"
              >
                <span>
                  <strong>New OTA Booking Arrived:</strong> {recentOtaAlert.channelName} booked{" "}
                  <strong>{recentOtaAlert.roomCategoryName ?? "a room"}</strong> (
                  {recentOtaAlert.checkInDate} → {recentOtaAlert.checkOutDate},{" "}
                  {recentOtaAlert.externalBookingId}).
                </span>
                <div className="flex items-center gap-3">
                  <Link
                    href="/dashboard/ota-reservations"
                    className="font-semibold underline"
                  >
                    Assign Room →
                  </Link>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setRecentOtaAlert(null)}
                    className="h-7 px-2 text-xs font-medium"
                  >
                    Dismiss
                  </Button>
                </div>
              </div>
            ) : null}
            <div className="mb-gutter-lg">
              <PaymentCategoryFields
                idPrefix="walkin"
                paymentCategory={paymentCategory}
                gstApplicable={applyGst}
                taxExemptionReason={taxExemptionReason}
                gstRate={gstTaxPercentage}
                reasonError={fieldErrors.taxExemptionReason}
                onPaymentCategoryChange={(next) => {
                  setPaymentCategory(next);
                  clearFieldError("taxExemptionReason");
                }}
                onGstApplicableChange={(next) => {
                  setApplyGst(next);
                  if (next) clearFieldError("taxExemptionReason");
                }}
                onTaxExemptionReasonChange={(next) => {
                  setTaxExemptionReason(next);
                  if (next.trim()) clearFieldError("taxExemptionReason");
                }}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-lg">
              <div className="flex flex-col gap-gutter-xs sm:col-span-2">
                <label
                  htmlFor="hotel-select"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  Hotel / Organisation <span className="text-error">*</span>
                </label>
                <Select
                  id="hotel-select"
                  aria-invalid={Boolean(fieldErrors.hotelId)}
                  value={hotelId}
                  onChange={(e) => void handleHotelChange(e.target.value)}
                  wrapperClassName="relative w-full"
                  className={fieldClass(SELECT_BASE_CLASS, Boolean(fieldErrors.hotelId))}
                  iconClassName="w-4 h-4 right-3"
                >
                  {!loaded ? (
                    <option value="">Loading properties...</option>
                  ) : hotels.length === 0 ? (
                    <option value="">No active hotel / organisation found</option>
                  ) : (
                    hotels.map((hotel) => (
                      <option key={hotel.id} value={hotel.id}>
                        {hotel.name}
                      </option>
                    ))
                  )}
                </Select>
                {renderFieldError(fieldErrors.hotelId, "err-walkin-hotel")}
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="checkin-date"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  Check-In Date <span className="text-error">*</span>
                </label>
                <DatePicker
                  id="checkin-date"
                  aria-label="Check-In Date"
                  value={checkInDate}
                  onChange={(nextValue) => void handleDateChange("checkInDate", nextValue)}
                  placeholder="Select check-in date"
                  className={`w-full ${
                    fieldErrors.checkInDate
                      ? "!border-error focus:!border-error focus:!ring-error/20"
                      : ""
                  }`}
                />
                {renderFieldError(fieldErrors.checkInDate, "err-walkin-checkin")}
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="checkout-date"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  Check-Out Date <span className="text-error">*</span>
                </label>
                <DatePicker
                  id="checkout-date"
                  aria-label="Check-Out Date"
                  value={checkOutDate}
                  min={checkInDate ? addDaysToIso(checkInDate, 1) : undefined}
                  onChange={(nextValue) => void handleDateChange("checkOutDate", nextValue)}
                  placeholder="Select check-out date"
                  className={`w-full ${
                    fieldErrors.checkOutDate
                      ? "!border-error focus:!border-error focus:!ring-error/20"
                      : ""
                  }`}
                />
                {renderFieldError(fieldErrors.checkOutDate, "err-walkin-checkout")}
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="room-category"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  Room Category <span className="text-error">*</span>
                </label>
                <Select
                  id="room-category"
                  aria-invalid={Boolean(fieldErrors.categoryId)}
                  value={categoryId}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  wrapperClassName="relative w-full"
                  className={fieldClass(SELECT_BASE_CLASS, Boolean(fieldErrors.categoryId))}
                  iconClassName="w-4 h-4 right-3"
                >
                  {!loaded ? (
                    <option value="">Loading categories...</option>
                  ) : categories.length === 0 ? (
                    <option value="">No active categories for selected hotel</option>
                  ) : (
                    <>
                      <option value="">Select room category</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {`${cat.name} (₹${formatInr(cat.nightlyRate)} / night)`}
                        </option>
                      ))}
                    </>
                  )}
                </Select>
                {renderFieldError(fieldErrors.categoryId, "err-walkin-category")}
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="room-number"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  Assign Available Room <span className="text-error">*</span>
                </label>
                <Select
                  id="room-number"
                  aria-invalid={Boolean(fieldErrors.roomId)}
                  value={roomId}
                  onChange={(e) => {
                    clearFieldError("roomId");
                    setRoomId(e.target.value);
                  }}
                  wrapperClassName="relative w-full"
                  className={fieldClass(SELECT_BASE_CLASS, Boolean(fieldErrors.roomId))}
                  iconClassName="w-4 h-4 right-3"
                >
                  {!loaded ? (
                    <option value="">Loading available rooms...</option>
                  ) : !categoryId ? (
                    <option value="">Select room category first</option>
                  ) : roomsForSelectedCategory.length === 0 ? (
                    <option value="">No available rooms for selected category &amp; dates</option>
                  ) : (
                    <>
                      <option value="">Select available room</option>
                      {roomsForSelectedCategory.map((room) => (
                        <option key={room.id} value={room.id}>
                          {`Room ${room.roomNumber} — ${room.categoryName} (Ready)`}
                        </option>
                      ))}
                    </>
                  )}
                </Select>
                {renderFieldError(fieldErrors.roomId, "err-walkin-room")}
              </div>

              {(categoryId || roomId) ? (
                <>
                  <div className="flex flex-col gap-gutter-xs">
                    <label
                      htmlFor="adults-count"
                      data-design-text-token="label-md"
                      className="font-label text-label-md text-on-surface"
                    >
                      Adults <span className="text-error">*</span>
                    </label>
                    <Select
                      id="adults-count"
                      aria-invalid={Boolean(fieldErrors.adults)}
                      value={adults}
                      onChange={(e) => {
                        clearFieldError("adults");
                        setAdults(e.target.value);
                        if (paymentMode !== "later") setAdvanceEdited(false);
                      }}
                      wrapperClassName="relative w-full"
                      className={fieldClass(SELECT_BASE_CLASS, Boolean(fieldErrors.adults))}
                      iconClassName="w-4 h-4 right-3"
                    >
                      <option value="">Select adults</option>
                      {adultOptions.map((count) => (
                        <option key={count} value={String(count)}>
                          {count === 1 ? "1 Adult" : `${count} Adults`}
                        </option>
                      ))}
                    </Select>
                    {renderFieldError(fieldErrors.adults, "err-walkin-adults")}
                  </div>

                  <div className="flex flex-col gap-gutter-xs">
                    <label
                      htmlFor="children-count"
                      data-design-text-token="label-md"
                      className="font-label text-label-md text-on-surface"
                    >
                      Children
                    </label>
                    <Select
                      id="children-count"
                      aria-invalid={Boolean(fieldErrors.children)}
                      value={children}
                      onChange={(e) => {
                        clearFieldError("children");
                        setChildren(e.target.value);
                      }}
                      wrapperClassName="relative w-full"
                      className={fieldClass(SELECT_BASE_CLASS, Boolean(fieldErrors.children))}
                      iconClassName="w-4 h-4 right-3"
                    >
                      <option value="">Select children</option>
                      {childOptions.map((count) => (
                        <option key={count} value={String(count)}>
                          {count === 1 ? "1 Child" : `${count} Children`}
                        </option>
                      ))}
                    </Select>
                    {renderFieldError(fieldErrors.children, "err-walkin-children")}
                  </div>
                </>
              ) : null}
            </div>
          </section>

          <section className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-lg">
            <header className="border-b border-border pb-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
              <div>
                <h2
                  data-design-text-token="section-heading"
                  className="font-section text-section-heading text-on-surface"
                >
                  Guest Information
                </h2>
                {selectedCategory ? (
                  <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
                    Room capacity: {1 + visibleAdditionalGuests.length} / {maxGuestCapacity} guests
                  </p>
                ) : null}
              </div>
              {maxAdditionalGuests > 0 ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={visibleAdditionalGuests.length >= maxAdditionalGuests}
                  onClick={() =>
                    setAdditionalGuestNames((prev) =>
                      prev.slice(0, maxAdditionalGuests).length < maxAdditionalGuests
                        ? [...prev.slice(0, maxAdditionalGuests), ""]
                        : prev.slice(0, maxAdditionalGuests),
                    )
                  }
                >
                  + Add Guest
                </Button>
              ) : null}
            </header>
            <div className="mb-gutter-lg">
              <PaymentCategoryFields
                idPrefix="walkin"
                paymentCategory={paymentCategory}
                gstApplicable={applyGst}
                taxExemptionReason={taxExemptionReason}
                gstRate={gstTaxPercentage}
                reasonError={fieldErrors.taxExemptionReason}
                onPaymentCategoryChange={(next) => {
                  setPaymentCategory(next);
                  clearFieldError("taxExemptionReason");
                }}
                onGstApplicableChange={(next) => {
                  setApplyGst(next);
                  if (next) clearFieldError("taxExemptionReason");
                }}
                onTaxExemptionReasonChange={(next) => {
                  setTaxExemptionReason(next);
                  if (next.trim()) clearFieldError("taxExemptionReason");
                }}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-lg">
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="guest-name"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  Full Name <span className="text-error">*</span>
                </label>
                <input
                  ref={nameRef}
                  id="guest-name"
                  type="text"
                  placeholder="Enter guest full name"
                  aria-invalid={Boolean(fieldErrors.guestName)}
                  value={guestName}
                  onChange={(e) => {
                    clearFieldError("guestName");
                    setGuestName(e.target.value);
                  }}
                  onBlur={() => {
                    const trimmed = guestName.trim();
                    if (trimmed && !isValidGuestName(trimmed)) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        guestName: "Enter a valid full name (at least 2 letters, no numbers).",
                      }));
                    } else {
                      clearFieldError("guestName");
                    }
                  }}
                  className={fieldClass(INPUT_BASE_CLASS, Boolean(fieldErrors.guestName))}
                />
                {renderFieldError(fieldErrors.guestName, "err-walkin-name")}
              </div>

              {visibleAdditionalGuests.map((extraName, index) => (
                <div key={`extra-guest-${index}`} className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`additional-guest-${index}`}
                      data-design-text-token="label-md"
                      className="font-label text-label-md text-on-surface"
                    >
                      Guest {index + 2} Full Name
                    </label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setAdditionalGuestNames((prev) =>
                          prev.slice(0, maxAdditionalGuests).filter((_, i) => i !== index),
                        )
                      }
                      className="h-6 px-2 text-xs"
                    >
                      Remove
                    </Button>
                  </div>
                  <input
                    id={`additional-guest-${index}`}
                    type="text"
                    placeholder={`Enter guest ${index + 2} full name`}
                    value={extraName}
                    onChange={(e) =>
                      setAdditionalGuestNames((prev) =>
                        prev.slice(0, maxAdditionalGuests).map((val, i) =>
                          i === index ? e.target.value : val,
                        ),
                      )
                    }
                    className={fieldClass(INPUT_BASE_CLASS, false)}
                  />
                </div>
              ))}

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="guest-phone"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  Mobile Number <span className="text-error">*</span>
                </label>
                <PhoneInput
                  inputRef={phoneRef}
                  id="guest-phone"
                  countryCode={guestCountryCode}
                  nationalNumber={guestPhone}
                  hasError={Boolean(fieldErrors.guestPhone)}
                  onPhoneChange={(nextCode, nextNumber) => {
                    clearFieldError("guestPhone");
                    setGuestCountryCode(nextCode);
                    setGuestPhone(nextNumber);
                  }}
                  onBlur={() => {
                    const err = guestPhone.trim()
                      ? validateNationalMobile(guestCountryCode, guestPhone, {
                          invalidMessage: "Enter a valid mobile number",
                        })
                      : null;
                    if (err) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        guestPhone: err,
                      }));
                    } else {
                      clearFieldError("guestPhone");
                    }
                  }}
                />
                {renderFieldError(fieldErrors.guestPhone, "err-walkin-phone")}
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="guest-email"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  Email Address
                </label>
                <input
                  ref={emailRef}
                  id="guest-email"
                  type="email"
                  placeholder="Enter email address"
                  aria-invalid={Boolean(fieldErrors.guestEmail)}
                  value={guestEmail}
                  onChange={(e) => {
                    clearFieldError("guestEmail");
                    setGuestEmail(e.target.value);
                  }}
                  onBlur={() => {
                    const trimmed = guestEmail.trim();
                    if (trimmed && !isValidGuestEmail(trimmed)) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        guestEmail: "Enter a valid email",
                      }));
                    } else {
                      clearFieldError("guestEmail");
                    }
                  }}
                  className={fieldClass(INPUT_BASE_CLASS, Boolean(fieldErrors.guestEmail))}
                />
                {renderFieldError(fieldErrors.guestEmail, "err-walkin-email")}
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="id-type"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  ID Proof Type <span className="text-error">*</span>
                </label>
                <Select
                  id="id-type"
                  aria-invalid={Boolean(fieldErrors.idProofType)}
                  value={idProofType}
                  onChange={(e) => {
                    clearFieldError("idProofType");
                    clearFieldError("idNumber");
                    setIdProofType(e.target.value);
                    setIdNumber("");
                  }}
                  wrapperClassName="relative w-full"
                  className={fieldClass(SELECT_BASE_CLASS, Boolean(fieldErrors.idProofType))}
                  iconClassName="w-4 h-4 right-3"
                >
                  <option value="">Select ID proof type</option>
                  {idProofOptions.map((opt) => (
                    <option key={opt.id} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
                {renderFieldError(fieldErrors.idProofType, "err-walkin-idtype")}
              </div>

              {idProofType ? (() => {
                const normalizedType = idProofType.trim().toLowerCase();
                const selectedOpt = idProofOptions.find(
                  (o) => o.value.trim().toLowerCase() === normalizedType,
                );
                const idMeta =
                  normalizedType === "aadhaar"
                    ? {
                        label: "Aadhaar Number",
                        placeholder: "1234 5678 9012",
                        hint: "12-digit Aadhaar number (masked automatically on save).",
                        inputMode: "numeric" as const,
                        maxLength: 14,
                      }
                    : normalizedType === "passport"
                      ? {
                          label: "Passport Number",
                          placeholder: "K1234567",
                          hint: "1 letter followed by 7 digits (e.g., K1234567).",
                          inputMode: "text" as const,
                          maxLength: 8,
                        }
                      : normalizedType === "dl"
                        ? {
                            label: "Driving License Number",
                            placeholder: "TS-1420200012345",
                            hint: "Indian Driving License format (e.g., TS-1420200012345).",
                            inputMode: "text" as const,
                            maxLength: 20,
                          }
                        : {
                            label: `${selectedOpt?.label ?? "ID"} Number`,
                            placeholder: `Enter ${(selectedOpt?.label ?? "ID").toLowerCase()} number`,
                            hint: "Stored on the guest KYC profile for this hotel.",
                            inputMode: "text" as const,
                            maxLength: 32,
                          };

                return (
                  <div className="flex flex-col gap-gutter-xs sm:col-span-2">
                    <label
                      htmlFor="walkin-id-number"
                      data-design-text-token="label-md"
                      className="font-label text-label-md text-on-surface"
                    >
                      {idMeta.label}
                    </label>
                    <input
                      id="walkin-id-number"
                      type="text"
                      inputMode={idMeta.inputMode}
                      maxLength={idMeta.maxLength}
                      placeholder={idMeta.placeholder}
                      aria-invalid={Boolean(fieldErrors.idNumber)}
                      value={idNumber}
                      onChange={(e) => {
                        clearFieldError("idNumber");
                        const raw = e.target.value;
                        const formatted =
                          normalizedType === "aadhaar" ||
                          normalizedType === "passport" ||
                          normalizedType === "dl"
                            ? formatIdNumberInput(normalizedType, raw)
                            : raw.slice(0, 32);
                        setIdNumber(formatted);
                      }}
                      onBlur={() => {
                        if (
                          idNumber.trim() &&
                          (normalizedType === "aadhaar" ||
                            normalizedType === "passport" ||
                            normalizedType === "dl")
                        ) {
                          const err = validateIdNumberForType(normalizedType, idNumber, true);
                          if (err) {
                            setFieldErrors((prev) => ({ ...prev, idNumber: err }));
                          } else {
                            clearFieldError("idNumber");
                          }
                        }
                      }}
                      className={fieldClass(
                        INPUT_BASE_CLASS,
                        Boolean(fieldErrors.idNumber),
                      )}
                    />
                    {fieldErrors.idNumber ? (
                      renderFieldError(fieldErrors.idNumber, "err-walkin-idnumber")
                    ) : (
                      <span className="font-supporting text-supporting-sm text-on-surface-muted">
                        {idMeta.hint}
                      </span>
                    )}
                  </div>
                );
              })() : null}

              <div className="flex flex-col gap-gutter-xs sm:col-span-2">
                <label
                  htmlFor="special-requests"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  Special Requests / Notes
                </label>
                <textarea
                  id="special-requests"
                  rows={2}
                  placeholder="Enter special requests or notes (early check-in, extra pillow...)"
                  value={specialRequests}
                  onChange={(e) => setSpecialRequests(e.target.value)}
                  className="p-gutter-md rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>
          </section>

          <section className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-lg">
            <header className="border-b border-border pb-gutter-md">
              <h2
                data-design-text-token="section-heading"
                className="font-section text-section-heading text-on-surface"
              >
                Payment &amp; Billing
              </h2>
            </header>
            <div className="mb-gutter-lg">
              <PaymentCategoryFields
                idPrefix="walkin"
                paymentCategory={paymentCategory}
                gstApplicable={applyGst}
                taxExemptionReason={taxExemptionReason}
                gstRate={gstTaxPercentage}
                reasonError={fieldErrors.taxExemptionReason}
                onPaymentCategoryChange={(next) => {
                  setPaymentCategory(next);
                  clearFieldError("taxExemptionReason");
                }}
                onGstApplicableChange={(next) => {
                  setApplyGst(next);
                  if (next) clearFieldError("taxExemptionReason");
                }}
                onTaxExemptionReasonChange={(next) => {
                  setTaxExemptionReason(next);
                  if (next.trim()) clearFieldError("taxExemptionReason");
                }}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-lg">
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="payment-mode"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  Payment Mode <span className="text-error">*</span>
                </label>
                <Select
                  id="payment-mode"
                  aria-invalid={Boolean(fieldErrors.paymentMode)}
                  value={paymentMode}
                  onChange={(e) => {
                    clearFieldError("paymentMode");
                    const nextMode = e.target.value as "" | WalkInPaymentMode;
                    setPaymentMode(nextMode);
                    clearFieldError("advanceAmount");
                    if (nextMode === "later") {
                      setAdvanceEdited(true);
                      setAdvanceAmount("0");
                    } else {
                      setAdvanceEdited(false);
                    }
                  }}
                  wrapperClassName="relative w-full"
                  className={fieldClass(SELECT_BASE_CLASS, Boolean(fieldErrors.paymentMode))}
                  iconClassName="w-4 h-4 right-3"
                >
                  <option value="">Select payment mode</option>
                  <option value="upi">UPI</option>
                  <option value="edc">Card (EDC Terminal)</option>
                  <option value="cash">Cash</option>
                  <option value="later">Pay at Checkout</option>
                </Select>
                {renderFieldError(fieldErrors.paymentMode, "err-walkin-payment-mode")}
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="advance-amount"
                  data-design-text-token="label-md"
                  className="font-label text-label-md text-on-surface"
                >
                  Advance Collected (₹)
                </label>
                <input
                  ref={advanceRef}
                  id="advance-amount"
                  type="text"
                  inputMode="decimal"
                  placeholder="Enter advance amount"
                  aria-invalid={Boolean(fieldErrors.advanceAmount)}
                  value={displayAdvanceValue}
                  onChange={(e) => {
                    clearFieldError("advanceAmount");
                    setAdvanceEdited(true);
                    const raw = e.target.value.replace(/[^0-9.,]/g, "");
                    const parts = raw.split(".");
                    const normalized =
                      parts.length > 2
                        ? `${parts[0]}.${parts.slice(1).join("")}`
                        : parts.length === 2
                          ? `${parts[0]}.${parts[1].slice(0, 2)}`
                          : raw;
                    setAdvanceAmount(normalized);
                  }}
                  className={fieldClass(
                    `${INPUT_BASE_CLASS} tabular-nums`,
                    Boolean(fieldErrors.advanceAmount),
                  )}
                />
                {renderFieldError(fieldErrors.advanceAmount, "err-walkin-advance")}
              </div>
            </div>
          </section>
        </div>
        <aside className="lg:col-span-4 bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-lg sticky top-36">
          <header className="border-b border-border pb-gutter-md">
            <h2
              data-design-text-token="section-heading"
              className="font-section text-section-heading text-on-surface"
            >
              Booking Summary
            </h2>
            <p
              data-design-text-token="supporting-sm"
              className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5"
            >
              {selectedHotel?.name ?? "V Convention"}
            </p>
          </header>

          <div className="flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <span
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface-muted"
              >
                Room
              </span>
              <span
                data-design-text-token="body-md"
                className="font-body text-body-md text-on-surface"
              >
                {selectedRoom && selectedCategory
                  ? `${selectedRoom.roomNumber} • ${selectedCategory.name}`
                  : selectedCategory
                    ? `— • ${selectedCategory.name}`
                    : "—"}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface-muted"
              >
                Stay Duration
              </span>
              <span
                data-design-text-token="body-md"
                className="font-body text-body-md text-on-surface tabular-nums"
              >
                {nights > 0 ? formatStayRangeLabel(checkInDate, checkOutDate) : "—"}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface-muted"
              >
                Guest Name
              </span>
              <span
                data-design-text-token="body-md"
                className="font-body text-body-md text-on-surface truncate max-w-[180px] text-right"
              >
                {guestName.trim() || "—"}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span
                data-design-text-token="label-md"
                className="font-label text-label-md text-on-surface-muted"
              >
                Guests
              </span>
              <span
                data-design-text-token="body-md"
                className="font-body text-body-md text-on-surface"
              >
                {adults !== "" || children !== ""
                  ? `${adults || "0"} ${adults === "1" ? "Adult" : "Adults"}, ${children || "0"} ${children === "1" ? "Child" : "Children"}`
                  : "—"}
              </span>
            </div>
          </div>

          <div className="border-t border-border pt-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <span
                data-design-text-token="body-md"
                className="font-body text-body-md text-on-surface-muted"
              >
                {`Room Tariff (${billableNights} × ₹${formatInr(nightlyRate)})`}
              </span>
              <span
                data-design-text-token="body-md"
                className="font-body text-body-md text-on-surface tabular-nums"
              >
                {`₹${formatInr(roomTariff)}`}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="walkin-apply-gst"
                className="inline-flex cursor-pointer items-center gap-2 select-none"
              >
                <input
                  id="walkin-apply-gst"
                  type="checkbox"
                  checked={applyGst}
                  onChange={(e) => {
                    setApplyGst(e.target.checked);
                    if (e.target.checked) clearFieldError("taxExemptionReason");
                  }}
                  className="h-4 w-4 cursor-pointer rounded border-border accent-primary"
                />
                <span
                  data-design-text-token="body-md"
                  className="font-body text-body-md text-on-surface-muted"
                >
                  {applyGst ? `GST (${gstTaxPercentage}%)` : "GST (Excluded)"}
                </span>
              </label>
              <span
                data-design-text-token="body-md"
                className={`font-body text-body-md tabular-nums ${
                  applyGst ? "text-on-surface" : "text-on-surface-muted line-through"
                }`}
              >
                {`₹${formatInr(gstAmount)}`}
              </span>
            </div>

            <div className="border-t border-border pt-gutter-sm mt-gutter-xs flex items-center justify-between">
              <span
                data-design-text-token="card-title"
                className="font-body text-card-title text-on-surface"
              >
                Total Payable
              </span>
              <span
                data-design-text-token="section-heading"
                className="font-section text-section-heading text-primary tabular-nums"
              >
                {`₹${formatInr(totalPayable)}`}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-gutter-sm pt-gutter-xs">
            <Button
              id="confirm-walkin-checkin-btn"
              variant="primary"
              size="md"
              type="submit"
              disabled={Boolean(submittingAction)}
              className={`w-full ${submittingAction === "check_in" ? "opacity-60 cursor-wait" : ""}`}
            >
              <span data-design-text-token="label-md" className="font-label text-label-md">
                {submittingAction === "check_in" ? "Saving..." : "Confirm Walk-In & Check In"}
              </span>
            </Button>

            <Button
              id="reserve-without-checkin-btn"
              variant="secondary"
              size="md"
              type="button"
              disabled={Boolean(submittingAction)}
              onClick={() => void submitBooking("reserve")}
              className={`w-full ${submittingAction === "reserve" ? "opacity-60 cursor-wait" : ""}`}
            >
              <span data-design-text-token="label-md" className="font-label text-label-md">
                {submittingAction === "reserve" ? "Saving..." : "Reserve Without Check-In"}
              </span>
            </Button>
          </div>
        </aside>
      </form>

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
