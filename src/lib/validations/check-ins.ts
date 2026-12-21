import { z } from "zod";
import { parseCurrencyAmount } from "@/lib/validations/walk-in-bookings";

export const CHECK_IN_RECORD_KINDS = ["walk_in", "allocation", "ota"] as const;
export type CheckInRecordKind = (typeof CHECK_IN_RECORD_KINDS)[number];

export const CHECK_IN_PAYMENT_MODES = ["upi", "edc", "cash", "later"] as const;
export type CheckInPaymentMode = (typeof CHECK_IN_PAYMENT_MODES)[number];

export const CHECK_IN_ID_PROOF_TYPES = ["aadhaar", "passport", "dl"] as const;
export type CheckInIdProofType = (typeof CHECK_IN_ID_PROOF_TYPES)[number];

export const listCheckInsQuerySchema = z.object({
  hotelId: z.string().trim().optional().default("all"),
  categoryId: z.string().trim().optional().default("all"),
  source: z.string().trim().optional().default("all"),
  status: z.string().trim().optional().default("all"),
  q: z.string().trim().max(120).optional().default(""),
});

export type ListCheckInsQuery = z.infer<typeof listCheckInsQuerySchema>;

export const completeCheckInSchema = z.object({
  recordKind: z.enum(CHECK_IN_RECORD_KINDS),
  recordId: z.string().uuid("Invalid reservation identifier."),
  roomId: z.string().uuid("Please select a valid room.").optional().nullable(),
  idProofType: z.enum(CHECK_IN_ID_PROOF_TYPES).optional(),
  idVerified: z.boolean().optional().default(true),
  collectBalance: z.boolean().optional().default(false),
  collectedAmount: z
    .preprocess(
      (raw) => (raw === undefined || raw === null || raw === "" ? 0 : parseCurrencyAmount(raw)),
      z
        .number({ message: "Enter a valid collected amount." })
        .min(0, "Collected amount cannot be negative.")
        .max(10_000_000, "Collected amount exceeds maximum limit."),
    )
    .optional()
    .default(0),
  paymentMode: z.enum(CHECK_IN_PAYMENT_MODES).optional().default("upi"),
  paymentCategory: z.enum(["online", "offline"]).optional().default("online"),
  gstApplicable: z.boolean().optional().default(true),
  taxExemptionReason: z.string().trim().max(240).optional().nullable(),
  remarks: z.string().trim().max(300, "Remarks must be 300 characters or fewer.").optional(),
});

export type CompleteCheckInInput = z.infer<typeof completeCheckInSchema>;
