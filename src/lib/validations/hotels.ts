import { z } from "zod";
import { isValidPhoneString, parsePhoneString } from "@/lib/utils/phone";

const optionalTrimmed = (max: number) =>
  z.preprocess(
    (value) => {
      if (typeof value !== "string") return value;
      const trimmed = value.trim();
      return trimmed.length === 0 ? null : trimmed;
    },
    z.string().max(max).nullable().optional(),
  );

const optionalPhone = z.preprocess(
  (value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  },
  z
    .string()
    .max(40)
    .refine(
      (value) => isValidPhoneString(value, { allowLandline: true }),
      "Enter a valid mobile number",
    )
    .transform((value) => parsePhoneString(value, { allowLandline: true })?.normalized ?? value)
    .nullable()
    .optional(),
);

const optionalFloorCount = z.preprocess(
  (value) => {
    if (value === "" || value === undefined || value === null) return null;
    if (typeof value === "string") {
      const parsed = Number.parseInt(value.trim(), 10);
      return Number.isNaN(parsed) ? value : parsed;
    }
    return value;
  },
  z.number().int().min(1).max(200).nullable().optional(),
);

const optionalGstNumber = z.preprocess(
  (value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim().toUpperCase();
    return trimmed.length === 0 ? null : trimmed;
  },
  z
    .string()
    .max(20)
    .regex(/^[A-Z0-9]+$/, "GST number must contain only letters and numbers.")
    .nullable()
    .optional(),
);

const optionalTimeString = z.preprocess(
  (value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  },
  z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be in HH:MM format.")
    .nullable()
    .optional(),
);

const MAX_LOGO_DATA_URL_LENGTH = 3_000_000;
const LOGO_DATA_URL_PATTERN = /^data:image\/(?:png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/;

const optionalLogoUrl = z.preprocess(
  (value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  },
  z
    .string()
    .refine((value) => {
      if (value.startsWith("data:")) {
        return value.length <= MAX_LOGO_DATA_URL_LENGTH && LOGO_DATA_URL_PATTERN.test(value);
      }
      return value.length <= 500 && (value.startsWith("/") || /^https?:\/\//i.test(value));
    }, "Logo must be a valid PNG, JPG, WEBP, or SVG image.")
    .nullable()
    .optional(),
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
    .transform((value) => value.toUpperCase().replace(/\s+/g, " "))
    .refine((value) => /^[A-Z0-9 -]+$/.test(value), "Code must contain only letters, numbers, spaces, and hyphens."),
  email: z.string().trim().email("Enter a valid email address.").max(160),
  phone: optionalPhone,
  address: optionalTrimmed(300),
  logoUrl: optionalLogoUrl,
  totalFloors: optionalFloorCount,
  gstNumber: optionalGstNumber,
  checkInTime: optionalTimeString,
  checkOutTime: optionalTimeString,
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
      .transform((value) => value.toUpperCase().replace(/\s+/g, " "))
      .refine((value) => /^[A-Z0-9 -]+$/.test(value), "Code must contain only letters, numbers, spaces, and hyphens.")
      .optional(),
    email: z.string().trim().email("Enter a valid email address.").max(160).optional(),
    phone: optionalPhone,
    address: optionalTrimmed(300),
    logoUrl: optionalLogoUrl,
    totalFloors: optionalFloorCount,
    gstNumber: optionalGstNumber,
    checkInTime: optionalTimeString,
    checkOutTime: optionalTimeString,
    status: z.enum(["active", "inactive"]).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, "At least one field must be provided.");

export type HotelCreateInput = z.infer<typeof hotelCreateSchema>;
export type HotelUpdateInput = z.infer<typeof hotelUpdateSchema>;
