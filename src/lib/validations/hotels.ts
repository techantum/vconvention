import { z } from "zod";

const optionalTrimmed = (max: number) =>
  z.preprocess(
    (value) => {
      if (typeof value !== "string") return value;
      const trimmed = value.trim();
      return trimmed.length === 0 ? null : trimmed;
    },
    z.string().max(max).nullable().optional(),
  );

export const hotelQuerySchema = z.object({
  status: z.enum(["active", "inactive"]).optional(),
});

export const hotelIdParamSchema = z.uuid();

export const hotelCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z
    .string()
    .trim()
    .min(2)
    .max(32)
    .transform((value) => value.toUpperCase())
    .refine((value) => /^[A-Z0-9-]+$/.test(value), "Code must contain only letters, numbers, and hyphens."),
  email: z.string().trim().email().max(160),
  phone: optionalTrimmed(40),
  address: optionalTrimmed(300),
  status: z.enum(["active", "inactive"]).default("active"),
});

export const hotelUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    code: z
      .string()
      .trim()
      .min(2)
      .max(32)
      .transform((value) => value.toUpperCase())
      .refine((value) => /^[A-Z0-9-]+$/.test(value), "Code must contain only letters, numbers, and hyphens.")
      .optional(),
    email: z.string().trim().email().max(160).optional(),
    phone: optionalTrimmed(40),
    address: optionalTrimmed(300),
    status: z.enum(["active", "inactive"]).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, "At least one field must be provided.");

export type HotelCreateInput = z.infer<typeof hotelCreateSchema>;
export type HotelUpdateInput = z.infer<typeof hotelUpdateSchema>;
