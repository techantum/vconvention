import { z } from "zod";
import {
  isValidGuestEmail,
  isValidGuestName,
  isValidGuestPhone,
} from "@/lib/validations/walk-in-bookings";

export const GUEST_SEGMENTS = ["vip", "corporate", "repeat", "regular"] as const;
export type GuestSegment = (typeof GUEST_SEGMENTS)[number];

export const GUEST_ID_PROOF_TYPES = ["aadhaar", "passport", "dl"] as const;
export type GuestIdProofType = (typeof GUEST_ID_PROOF_TYPES)[number];

export const GUEST_STATUSES = ["active", "disabled"] as const;
export type GuestStatus = (typeof GUEST_STATUSES)[number];

export const GUEST_SEGMENT_FILTERS = ["all", "vip", "corporate", "repeat", "regular"] as const;
export type GuestSegmentFilter = (typeof GUEST_SEGMENT_FILTERS)[number];

export const GUEST_STAY_STATUS_FILTERS = ["all", "checked-in", "upcoming", "past"] as const;
export type GuestStayStatusFilter = (typeof GUEST_STAY_STATUS_FILTERS)[number];

export const GUEST_KYC_FILTERS = ["all", "verified", "pending"] as const;
export type GuestKycFilter = (typeof GUEST_KYC_FILTERS)[number];

export function normalizeIndianPhone(value: string): string {
  return value.trim().replace(/^\+91/, "").replace(/[\s-]/g, "");
}

export function formatIdNumberInput(idProofType: string, rawValue: string): string {
  if (idProofType === "aadhaar") {
    const digits = rawValue.replace(/\D/g, "").slice(0, 12);
    return digits.replace(/(\d{4})(?=\d)/g, "$1 ");
  }

  if (idProofType === "passport") {
    const upper = rawValue.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const firstLetterIdx = upper.search(/[A-Z]/);
    if (firstLetterIdx === -1) return "";
    const first = upper[firstLetterIdx]!;
    const restDigits = upper.slice(firstLetterIdx + 1).replace(/\D/g, "").slice(0, 7);
    return `${first}${restDigits}`;
  }

  if (idProofType === "dl") {
    return rawValue
      .toUpperCase()
      .replace(/[^A-Z0-9\s/-]/g, "")
      .slice(0, 20);
  }

  return rawValue.slice(0, 32);
}

export function isMaskedStoredId(idProofType: string, value: string): boolean {
  const trimmed = value.trim().toUpperCase();
  if (!trimmed) return false;
  if (idProofType === "aadhaar") {
    return /^X{4}\sX{4}\s\d{4}$/.test(trimmed) || /^X{4}-X{4}-\d{4}$/.test(trimmed);
  }
  if (idProofType === "passport") {
    return /^X{4}\d{4}$/.test(trimmed);
  }
  if (idProofType === "dl") {
    return /^[A-Z]{2}-X{4}-X{4}-[A-Z0-9]{4}$/.test(trimmed);
  }
  return false;
}

export function validateIdNumberForType(
  idProofType: string,
  rawValue: string,
  allowAlreadyMasked = false,
): string | null {
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  if (!idProofType) {
    return "Please select an ID Proof Type first.";
  }

  if (allowAlreadyMasked && isMaskedStoredId(idProofType, trimmed)) {
    return null;
  }

  if (idProofType === "aadhaar") {
    const digits = trimmed.replace(/\s+/g, "");
    if (!/^\d{12}$/.test(digits)) {
      return "Aadhaar number must be exactly 12 digits (e.g., 1234 5678 9012).";
    }
    return null;
  }

  if (idProofType === "passport") {
    const normalized = trimmed.toUpperCase();
    if (!/^[A-Z]\d{7}$/.test(normalized)) {
      return "Passport number must be 1 letter followed by 7 digits (e.g., K1234567).";
    }
    return null;
  }

  if (idProofType === "dl") {
    const upper = trimmed.toUpperCase();
    if (!/^[A-Z0-9\s/-]+$/.test(upper) || /[\s/-]{2,}/.test(upper)) {
      return "Enter a valid Indian Driving Licence number (e.g., TS-1420200012345).";
    }
    const compact = upper.replace(/[\s/-]/g, "");
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{4,12}$/.test(compact) || !/\d{4}$/.test(compact) || compact.length < 11 || compact.length > 16) {
      return "Enter a valid Indian Driving Licence number (e.g., TS-1420200012345).";
    }
    return null;
  }

  return "Invalid ID Proof Type.";
}

export function maskIdNumber(idProofType: string, rawValue: string): string {
  const trimmed = rawValue.trim();
  if (!trimmed) return "";
  if (isMaskedStoredId(idProofType, trimmed)) {
    return trimmed.toUpperCase();
  }

  if (idProofType === "aadhaar") {
    const digits = trimmed.replace(/\D/g, "");
    return `XXXX XXXX ${digits.slice(-4)}`;
  }

  if (idProofType === "passport") {
    const upper = trimmed.toUpperCase().replace(/[^A-Z0-9]/g, "");
    return `XXXX${upper.slice(-4)}`;
  }

  const compact = trimmed.toUpperCase().replace(/[\s/-]/g, "");
  const statePrefix = compact.slice(0, 2);
  const last4 = compact.slice(-4);
  return `${statePrefix}-XXXX-XXXX-${last4}`;
}

export const listGuestsQuerySchema = z.object({
  hotelId: z.string().uuid().optional(),
  segment: z.enum(GUEST_SEGMENT_FILTERS).optional().default("all"),
  stayStatus: z.enum(GUEST_STAY_STATUS_FILTERS).optional().default("all"),
  kycStatus: z.enum(GUEST_KYC_FILTERS).optional().default("all"),
  q: z.string().trim().max(120).optional(),
});

export type ListGuestsQuery = z.infer<typeof listGuestsQuerySchema>;

export const guestIdParamSchema = z.string().uuid("Invalid guest identifier.");

export const upsertGuestSchema = z
  .object({
    hotelId: z.string().uuid("Please select a hotel.").optional().nullable(),
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(120, "Full name must be 120 characters or fewer.")
      .refine(isValidGuestName, {
        message: "Enter a valid full name using letters and spaces.",
      }),
    phone: z
      .string()
      .trim()
      .min(1, "Mobile number is required.")
      .transform(normalizeIndianPhone)
      .refine((val) => /^\d{10}$/.test(val), {
        message: "Enter a valid mobile number",
      })
      .refine((val) => isValidGuestPhone(val), {
        message: "Enter a valid mobile number",
      }),
    email: z
      .string()
      .trim()
      .max(160, "Email address is too long.")
      .optional()
      .nullable()
      .transform((val) => (val ? val.toLowerCase() : ""))
      .refine((val) => val === "" || isValidGuestEmail(val), {
        message: "Enter a valid email",
      }),
    segment: z
      .enum(GUEST_SEGMENTS, {
        message: "Please select a guest tier.",
      })
      .default("regular"),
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
      .transform((val) => (val && val.length > 0 ? val : null)),
  })
  .superRefine((data, ctx) => {
    if (!data.idNumber) return;
    const err = validateIdNumberForType(data.idProofType, data.idNumber, true);
    if (err) {
      ctx.addIssue({
        code: "custom",
        path: ["idNumber"],
        message: err,
      });
    }
  });

export type UpsertGuestInput = z.infer<typeof upsertGuestSchema>;

export const toggleGuestStatusSchema = z.object({
  status: z.enum(GUEST_STATUSES),
});
