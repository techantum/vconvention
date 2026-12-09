import { z } from "zod";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

const isoDateSchema = z
  .string()
  .trim()
  .refine(isValidIsoDate, "Please enter a valid date (YYYY-MM-DD).");

const positiveRateSchema = z.coerce
  .number()
  .finite("Amount must be a valid number.")
  .positive("Amount must be greater than 0.")
  .max(10_000_000, "Amount exceeds the allowed maximum.")
  .transform((value) => Math.round(value * 100) / 100);

const nonNegativeRateSchema = z.coerce
  .number()
  .finite("Amount must be a valid number.")
  .min(0, "Pricing values cannot be negative.")
  .max(10_000_000, "Amount exceeds the allowed maximum.")
  .transform((value) => Math.round(value * 100) / 100);

export const pricingIdSchema = z.string().uuid("Invalid rate plan ID.");

export const roomPricingQuerySchema = z.object({
  hotelId: z.string().uuid().optional(),
  roomCategoryId: z.string().uuid().optional(),
  status: z.enum(["active", "inactive"]).optional(),
});

export const ratePlanPayloadSchema = z
  .object({
    hotelId: z.string().uuid("Please select a valid hotel / property."),
    roomCategoryId: z.string().uuid("Please select a valid room category."),
    planName: z
      .string()
      .trim()
      .min(1, "Rate plan name is required.")
      .max(150, "Rate plan name must be 150 characters or fewer."),
    weekdayRate: positiveRateSchema,
    weekendRate: nonNegativeRateSchema,
    corporateRate: nonNegativeRateSchema.default(0),
    extraAdultCharge: nonNegativeRateSchema,
    defaultMealPlan: z
      .string()
      .trim()
      .min(1, "Please select a valid default meal plan.")
      .max(80, "Default meal plan is too long."),
    effectiveFrom: isoDateSchema,
    effectiveUntil: isoDateSchema,
    status: z.enum(["active", "inactive"]).default("active"),
  })
  .refine((data) => data.effectiveUntil >= data.effectiveFrom, {
    path: ["effectiveUntil"],
    message: "Effective Until date must be on or after Effective From date.",
  });

export const pricingStatusSchema = z.object({
  status: z.enum(["active", "inactive"]),
});

export type RoomPricingQueryInput = z.infer<typeof roomPricingQuerySchema>;
export type RatePlanPayloadInput = z.infer<typeof ratePlanPayloadSchema>;
export type PricingStatusInput = z.infer<typeof pricingStatusSchema>;
