import { z } from "zod";
import { parseIsoDate, type AllocationSource, type AllocationStatus } from "@/lib/rooms/rules";
import { parsePhoneString } from "@/lib/utils/phone";
import {
  isValidGuestEmail,
  isValidGuestName,
  isValidGuestPhone,
  parseCurrencyAmount,
} from "@/lib/validations/walk-in-bookings";

export const RESERVATION_SOURCE_FILTERS = [
  "all",
  "walk-in",
  "booking-com",
  "makemytrip",
  "agoda",
] as const;
export type ReservationSourceFilter = (typeof RESERVATION_SOURCE_FILTERS)[number];

export const RESERVATION_STATUS_FILTERS = [
  "all",
  "confirmed",
  "checked-in",
  "pending-payment",
  "checked-out",
  "cancelled",
] as const;
export type ReservationStatusFilter = (typeof RESERVATION_STATUS_FILTERS)[number];

export const RESERVATION_EDIT_SOURCES = [
  "walk-in",
  "booking-com",
  "makemytrip",
  "agoda",
  "direct",
] as const;
export type ReservationEditSource = (typeof RESERVATION_EDIT_SOURCES)[number];

export const RESERVATION_EDIT_STATUSES = [
  "confirmed",
  "checked-in",
  "pending",
  "checked-out",
  "cancelled",
] as const;
export type ReservationEditStatus = (typeof RESERVATION_EDIT_STATUSES)[number];

const isoDateString = z
  .string()
  .trim()
  .refine((val) => parseIsoDate(val) !== null, {
    message: "Please select a valid date.",
  });

export const listReservationsQuerySchema = z.object({
  hotelId: z.string().trim().optional(),
  source: z.string().trim().min(1).max(80).optional().default("all"),
  status: z.enum(RESERVATION_STATUS_FILTERS).optional().default("all"),
  q: z.string().trim().max(120).optional(),
});

export type ListReservationsQuery = z.infer<typeof listReservationsQuerySchema>;

export const reservationIdParamSchema = z.string().uuid("Invalid reservation ID.");

export const updateReservationSchema = z
  .object({
    guestName: z
      .string()
      .trim()
      .min(2, "Guest name must be at least 2 characters.")
      .max(120, "Guest name must be 120 characters or fewer.")
      .refine(isValidGuestName, {
        message: "Enter a valid full name using letters and spaces.",
      }),
    guestPhone: z
      .string()
      .trim()
      .max(30, "Phone number is too long.")
      .refine((val) => !val || isValidGuestPhone(val), {
        message: "Enter a valid mobile number",
      })
      .transform((val) => (val ? (parsePhoneString(val)?.normalized ?? val.trim()) : "")),
    guestEmail: z
      .string()
      .trim()
      .max(160, "Email address is too long.")
      .refine((val) => !val || isValidGuestEmail(val), {
        message: "Enter a valid email address (e.g., guest@domain.com).",
      })
      .optional(),
    adults: z.coerce.number().int().min(1).max(12).optional(),
    children: z.coerce.number().int().min(0).max(12).optional(),
    idProofType: z.enum(["", "aadhaar", "passport", "dl"]).optional(),
    specialRequests: z.string().trim().max(500).nullable().optional(),
    paymentMode: z.enum(["upi", "edc", "cash", "later"]).optional(),
    paymentCategory: z.enum(["online", "offline"]).optional(),
    gstApplicable: z.boolean().optional(),
    taxExemptionReason: z.string().trim().max(240).optional().nullable(),
    advanceAmount: z.preprocess(
      (raw) => (raw === undefined || raw === "" || raw === null ? undefined : parseCurrencyAmount(raw)),
      z
        .number({ message: "Enter a valid advance amount." })
        .min(0, "Advance amount cannot be negative.")
        .max(10_000_000, "Advance amount exceeds maximum limit.")
        .optional(),
    ),
    categoryId: z.string().uuid("Please select a valid room category."),
    roomId: z.string().uuid("Please select an assigned room."),
    checkInDate: isoDateString,
    checkOutDate: isoDateString,
    sourceKey: z.string().trim().min(1).max(80),
    totalPayable: z.preprocess(
      (raw) => parseCurrencyAmount(raw),
      z
        .number({ message: "Enter a valid total tariff amount." })
        .min(0, "Total tariff cannot be negative.")
        .max(10_000_000, "Total tariff exceeds maximum limit."),
    ),
    statusKey: z.enum(RESERVATION_EDIT_STATUSES),
  })
  .refine((data) => data.checkOutDate > data.checkInDate, {
    message: "Check-out date must be after check-in date.",
    path: ["checkOutDate"],
  });

export type UpdateReservationInput = z.infer<typeof updateReservationSchema>;

function slugifySourceKey(label: string): string {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "direct";
}

export function mapEditSourceToAllocation(sourceKey: string): {
  source: AllocationSource;
  channelName: string;
} {
  switch (sourceKey) {
    case "walk-in":
      return { source: "walk_in", channelName: "Front Desk Walk-In" };
    case "booking-com":
      return { source: "ota", channelName: "Booking.com" };
    case "makemytrip":
      return { source: "ota", channelName: "MakeMyTrip" };
    case "agoda":
      return { source: "ota", channelName: "Agoda" };
    case "direct":
      return { source: "direct", channelName: "Direct Booking" };
    default:
      return { source: "ota", channelName: sourceKey };
  }
}

export function mapAllocationSourceToKeys(
  source: AllocationSource,
  channelName: string | null,
): {
  sourceKey: string;
  sourceLabel: string;
} {
  if (source === "walk_in") {
    return { sourceKey: "walk-in", sourceLabel: "Walk-In" };
  }
  const trimmedChannel = (channelName ?? "").trim();
  const normalizedChannel = trimmedChannel.toLowerCase();
  if (normalizedChannel.includes("booking.com") || normalizedChannel === "booking") {
    return { sourceKey: "booking-com", sourceLabel: "Booking.com" };
  }
  if (normalizedChannel.includes("makemytrip") || normalizedChannel.includes("mmt")) {
    return { sourceKey: "makemytrip", sourceLabel: "MakeMyTrip" };
  }
  if (normalizedChannel.includes("agoda")) {
    return { sourceKey: "agoda", sourceLabel: "Agoda" };
  }
  if (source === "direct" && (!trimmedChannel || normalizedChannel === "direct" || normalizedChannel === "direct booking")) {
    return { sourceKey: "direct", sourceLabel: "Direct" };
  }
  if (trimmedChannel.length > 0) {
    return { sourceKey: slugifySourceKey(trimmedChannel), sourceLabel: trimmedChannel };
  }
  return { sourceKey: source === "ota" ? "ota" : "direct", sourceLabel: source === "ota" ? "OTA" : "Direct" };
}

export function mapEditStatusToDb(statusKey: ReservationEditStatus): {
  bookingStatus: AllocationStatus;
  markPendingPayment: boolean;
} {
  switch (statusKey) {
    case "checked-in":
      return { bookingStatus: "checked_in", markPendingPayment: false };
    case "checked-out":
      return { bookingStatus: "checked_out", markPendingPayment: false };
    case "cancelled":
      return { bookingStatus: "cancelled", markPendingPayment: false };
    case "pending":
      return { bookingStatus: "confirmed", markPendingPayment: true };
    case "confirmed":
    default:
      return { bookingStatus: "confirmed", markPendingPayment: false };
  }
}
