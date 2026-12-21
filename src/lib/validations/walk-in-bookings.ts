import { z } from "zod";
import { parseIsoDate } from "@/lib/rooms/rules";
import { isValidPhoneString, parsePhoneString } from "@/lib/utils/phone";

export const WALK_IN_ID_PROOF_TYPES = ["aadhaar", "passport", "dl"] as const;
export type WalkInIdProofType = (typeof WALK_IN_ID_PROOF_TYPES)[number];

export const WALK_IN_PAYMENT_MODES = ["upi", "edc", "cash", "later"] as const;
export type WalkInPaymentMode = (typeof WALK_IN_PAYMENT_MODES)[number];

export const WALK_IN_ACTIONS = ["check_in", "reserve"] as const;
export type WalkInActionMode = (typeof WALK_IN_ACTIONS)[number];

const uuidSchema = z.string().uuid("Please select a valid option.");

const isoDateString = z
  .string()
  .trim()
  .refine((val) => parseIsoDate(val) !== null, {
    message: "Please select a valid date.",
  });

export function isValidGuestPhone(value: string): boolean {
  return isValidPhoneString(value);
}

export function isValidGuestName(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length < 2 || trimmed.length > 120) return false;
  return /^[\p{L}\s.'-]+$/u.test(trimmed);
}

export function isValidGuestEmail(value: string): boolean {
  return z.string().trim().email().safeParse(value).success;
}

export function parseCurrencyAmount(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : Number.NaN;
  if (typeof value === "string") {
    const cleaned = value.replace(/[₹,\s]/g, "").trim();
    if (!cleaned) return Number.NaN;
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : Number.NaN;
  }
  return Number.NaN;
}

export const walkInWorkspaceQuerySchema = z.object({
  hotelId: uuidSchema.optional(),
  startDate: isoDateString.optional(),
  endDate: isoDateString.optional(),
});

export const createWalkInBookingSchema = z
  .object({
    hotelId: uuidSchema,
    categoryId: uuidSchema,
    roomId: z.string().trim().min(1, "Please assign an available room."),
    inventoryRoom: z
      .object({
        roomNumber: z.string().trim().min(1).max(32),
        floor: z.string().trim().min(1).max(40),
        location: z.string().trim().max(120).optional().nullable(),
        description: z.string().trim().max(500).optional().nullable(),
      })
      .optional()
      .nullable(),
    checkInDate: isoDateString,
    checkOutDate: isoDateString,
    adults: z.coerce.number().int().min(1, "At least 1 adult is required.").max(12),
    children: z.coerce.number().int().min(0, "Children cannot be negative.").max(12),
    guestName: z
      .string()
      .trim()
      .min(2, "Guest full name must be at least 2 characters.")
      .max(120, "Guest full name must be 120 characters or fewer.")
      .refine(isValidGuestName, {
        message: "Enter a valid full name using letters and spaces.",
      }),
    guestPhone: z
      .string()
      .trim()
      .min(1, "Mobile number is required.")
      .refine((val) => isValidPhoneString(val), {
        message: "Enter a valid mobile number",
      })
      .transform((val) => parsePhoneString(val)?.normalized ?? val.trim()),
    guestEmail: z
      .string()
      .trim()
      .max(160, "Email address is too long.")
      .optional()
      .nullable()
      .transform((val) => (val ? val.toLowerCase() : ""))
      .refine(
        (val) => val === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
        "Enter a valid email",
      ),
    idProofType: z
      .string()
      .trim()
      .min(1, "Please select an ID proof type.")
      .max(80)
      .default("aadhaar"),
    idNumber: z
      .string()
      .trim()
      .max(32, "ID number must be 32 characters or fewer.")
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    specialRequests: z
      .string()
      .trim()
      .max(500, "Special requests must be 500 characters or fewer.")
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    paymentMode: z.enum(WALK_IN_PAYMENT_MODES).default("upi"),
    paymentCategory: z.enum(["online", "offline"]).default("online"),
    applyGst: z.boolean().default(true),
    taxExemptionReason: z
      .string()
      .trim()
      .max(240, "Exemption reason must be 240 characters or fewer.")
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    advanceAmount: z.preprocess(
      (raw) => {
        if (typeof raw === "string" && raw.trim() === "") return 0;
        return parseCurrencyAmount(raw);
      },
      z
        .number({ message: "Enter a valid advance amount (0 or greater)." })
        .min(0, "Advance amount cannot be negative.")
        .max(10_000_000, "Advance amount exceeds maximum limit."),
    ),
    action: z.enum(WALK_IN_ACTIONS).default("check_in"),
  })
  .refine((data) => data.checkOutDate > data.checkInDate, {
    message: "Check-out date must be after check-in date.",
    path: ["checkOutDate"],
  });

export type CreateWalkInBookingInput = z.infer<typeof createWalkInBookingSchema>;
