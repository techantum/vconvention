import { z } from "zod";
import { parseCurrencyAmount } from "@/lib/validations/walk-in-bookings";

export const CHECKOUT_RECORD_KINDS = ["walk_in", "allocation"] as const;
export type CheckoutRecordKind = (typeof CHECKOUT_RECORD_KINDS)[number];

export const CHECKOUT_PAYMENT_MODES = ["upi", "edc", "cash"] as const;
export type CheckoutPaymentMode = (typeof CHECKOUT_PAYMENT_MODES)[number];

export const CHECKOUT_ROOM_NEXT_STATUSES = ["cleaning", "maintenance"] as const;
export type CheckoutRoomNextStatus = (typeof CHECKOUT_ROOM_NEXT_STATUSES)[number];

export const CHECKOUT_INSPECTION_ACTIONS = ["keep", "mark_passed", "schedule_audit"] as const;
export type CheckoutInspectionAction = (typeof CHECKOUT_INSPECTION_ACTIONS)[number];

export const listCheckoutsQuerySchema = z.object({
  hotelId: z.string().trim().optional().default("all"),
  categoryId: z.string().trim().optional().default("all"),
  inspection: z.string().trim().optional().default("all"),
  folioStatus: z.string().trim().optional().default("all"),
  stayStatus: z.string().trim().optional().default("all"),
  q: z.string().trim().max(120).optional().default(""),
});

export type ListCheckoutsQuery = z.infer<typeof listCheckoutsQuerySchema>;

export const completeCheckoutSchema = z.object({
  recordKind: z.enum(CHECKOUT_RECORD_KINDS),
  recordId: z.string().uuid("Invalid reservation identifier."),
  collectBalance: z.boolean().optional().default(false),
  collectedAmount: z
    .preprocess(
      (raw) => (raw === undefined || raw === null || raw === "" ? 0 : parseCurrencyAmount(raw)),
      z
        .number({ message: "Enter a valid settlement amount." })
        .min(0, "Settlement amount cannot be negative.")
        .max(10_000_000, "Settlement amount exceeds maximum limit."),
    )
    .optional()
    .default(0),
  paymentMode: z.enum(CHECKOUT_PAYMENT_MODES).optional().default("upi"),
  paymentCategory: z.enum(["online", "offline"]).optional().default("online"),
  gstApplicable: z.boolean().optional().default(true),
  taxExemptionReason: z.string().trim().max(240).optional().nullable(),
  inspectionAction: z.enum(CHECKOUT_INSPECTION_ACTIONS).optional().default("keep"),
  nextRoomStatus: z.enum(CHECKOUT_ROOM_NEXT_STATUSES).optional().default("cleaning"),
  confirmScheduleOverride: z.boolean().optional().default(false),
  remarks: z.string().trim().max(300, "Remarks must be 300 characters or fewer.").optional(),
});

export type CompleteCheckoutInput = z.infer<typeof completeCheckoutSchema>;
