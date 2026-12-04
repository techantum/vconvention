import { z } from "zod";

export const roomCategoryIdSchema = z.string().uuid("Invalid room category ID.");

export const roomCategoryQuerySchema = z.object({
  status: z.enum(["active", "inactive"]).optional(),
  hotelId: z.string().uuid().optional(),
});

export const roomCategoryPayloadSchema = z.object({
  hotelId: z.string().uuid("Please select a valid property."),
  name: z
    .string()
    .trim()
    .min(1, "Category name is required.")
    .max(120, "Category name must be 120 characters or fewer."),
  code: z
    .string()
    .trim()
    .min(2, "Category code must be at least 2 characters.")
    .max(32, "Category code must be 32 characters or fewer.")
    .regex(/^[A-Za-z0-9_-]+$/, "Category code may only use letters, numbers, hyphens, and underscores.")
    .transform((value) => value.toUpperCase()),
  roomAreaSqft: z.coerce
    .number()
    .int("Room area must be a whole number.")
    .positive("Room area must be greater than 0 sq. ft.")
    .max(100_000, "Room area is too large."),
  beddingConfiguration: z
    .string()
    .trim()
    .min(1, "Bedding configuration is required.")
    .max(200, "Bedding configuration must be 200 characters or fewer."),
  baseRate: z.coerce
    .number()
    .finite("Base rate must be a valid number.")
    .positive("Base rate must be greater than 0.")
    .max(10_000_000, "Base rate exceeds the allowed maximum.")
    .transform((value) => Math.round(value * 100) / 100),
  maxAdults: z.coerce
    .number()
    .int("Maximum adults must be a whole number.")
    .min(1, "Maximum adults must be at least 1.")
    .max(50, "Maximum adults cannot exceed 50."),
  maxChildren: z.coerce
    .number()
    .int("Maximum children must be a whole number.")
    .min(0, "Maximum children cannot be negative.")
    .max(50, "Maximum children cannot exceed 50."),
  status: z.enum(["active", "inactive"]).default("active"),
});

export const roomCategoryStatusSchema = z.object({
  status: z.enum(["active", "inactive"]),
});

export type RoomCategoryQueryInput = z.infer<typeof roomCategoryQuerySchema>;
export type RoomCategoryPayloadInput = z.infer<typeof roomCategoryPayloadSchema>;
export type RoomCategoryStatusInput = z.infer<typeof roomCategoryStatusSchema>;
