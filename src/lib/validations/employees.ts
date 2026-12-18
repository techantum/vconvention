import { z } from "zod";

export const employeeIdSchema = z.uuid("Invalid employee ID.");

export const employeeQuerySchema = z.object({
  hotelId: z.uuid().optional(),
});

const INDIAN_MOBILE_REGEX = /^(?:\+91[\s-]?)?[6-9]\d{9}$/;
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

const optionalPhoneSchema = z
  .string()
  .trim()
  .max(40, "Phone number must be 40 characters or fewer.")
  .nullable()
  .optional()
  .transform((val) => {
    if (!val) return null;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  })
  .refine((val) => val === null || INDIAN_MOBILE_REGEX.test(val), {
    message: "Enter a valid 10-digit mobile number starting with 6-9.",
  });

const optionalEmailSchema = z
  .string()
  .trim()
  .max(255, "Email must be 255 characters or fewer.")
  .nullable()
  .optional()
  .transform((val) => {
    if (!val) return null;
    const trimmed = val.trim().toLowerCase();
    return trimmed.length > 0 ? trimmed : null;
  })
  .refine((val) => val === null || EMAIL_REGEX.test(val), {
    message: "Enter a valid email address (e.g. name@domain.com).",
  });

const optionalRoomsSchema = z
  .string()
  .trim()
  .max(1000, "Rooms selection is too long.")
  .nullable()
  .optional()
  .transform((val) => {
    if (!val) return null;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  });

export const employeePayloadSchema = z
  .object({
    hotelId: z.uuid("Please select a valid hotel / organisation."),
    name: z
      .string()
      .trim()
      .min(1, "Employee name is required.")
      .max(120, "Employee name must be 120 characters or fewer."),
    role: z
      .string()
      .trim()
      .min(1, "Role is required.")
      .max(120, "Role must be 120 characters or fewer."),
    floor: z
      .string()
      .trim()
      .min(1, "Floor is required.")
      .max(300, "Floor must be 300 characters or fewer."),
    rooms: optionalRoomsSchema,
    shift: z
      .string()
      .trim()
      .min(1, "Shift is required.")
      .max(120, "Shift must be 120 characters or fewer."),
    phone: optionalPhoneSchema,
    email: optionalEmailSchema,
    status: z.enum(["active", "inactive"]).default("active"),
  })
  .strict();

export const employeeStatusSchema = z.object({
  status: z.enum(["active", "inactive"]),
});

export type EmployeeQueryInput = z.infer<typeof employeeQuerySchema>;
export type EmployeePayloadInput = z.infer<typeof employeePayloadSchema>;
