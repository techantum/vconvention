import { z } from "zod";
import { isValidPhoneString, parsePhoneString } from "@/lib/utils/phone";
import {
  allPermissionDefinitions,
  EXTENDED_ACTION_RESOURCES,
  PERMISSION_ACTIONS,
  PERMISSION_RESOURCES,
  ROLE_MODULE_ACTIONS,
} from "@/lib/permissions/catalog";

const maxRolePermissions = allPermissionDefinitions().length;

export function isValidMobileNumber(value: string) {
  return isValidPhoneString(value);
}

export function isValidPassword(value: string) {
  return (
    value.length >= 8 &&
    value.length <= 128 &&
    /[A-Z]/.test(value) &&
    /\d/.test(value) &&
    /[^A-Za-z0-9\s]/.test(value) &&
    !/\s/.test(value)
  );
}

const permissionKeySchema = z.string().refine((value) => {
  const [resource, action, ...extra] = value.split(".");
  const allowedActions = EXTENDED_ACTION_RESOURCES.some((extended) => extended === resource)
    ? PERMISSION_ACTIONS
    : ROLE_MODULE_ACTIONS;
  return (
    extra.length === 0 &&
    PERMISSION_RESOURCES.some((candidate) => candidate === resource) &&
    allowedActions.some((candidate) => candidate === action)
  );
}, "Unknown permission.");

export const createUserSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    email: z.email().trim().toLowerCase(),
    phone: z
      .string()
      .trim()
      .refine((value) => value === "" || isValidMobileNumber(value), "Please enter a valid mobile number.")
      .transform((value) => (value ? (parsePhoneString(value)?.normalized ?? value) : value))
      .optional()
      .nullable(),
    password: z.string().refine(isValidPassword, "Password must be at least 8 characters and include one uppercase letter, one number, one symbol, and no spaces."),
    roleId: z.uuid(),
    hotelId: z.uuid().nullable(),
  })
  .strict();

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    phone: z
      .string()
      .trim()
      .refine((value) => value === "" || isValidMobileNumber(value), "Please enter a valid mobile number.")
      .transform((value) => (value ? (parsePhoneString(value)?.normalized ?? value) : value))
      .optional()
      .nullable(),
    status: z.enum(["active", "suspended"]).optional(),
    roleId: z.uuid().optional(),
    hotelId: z.uuid().nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Provide at least one field to update.")
  .refine(
    (value) => (value.roleId === undefined) === (value.hotelId === undefined),
    "Role and hotel must be updated together.",
  );

export const resetUserPasswordSchema = z
  .object({
    password: z.string().refine(isValidPassword, "Password must be at least 8 characters and include one uppercase letter, one number, one symbol, and no spaces."),
  })
  .strict();

export const createRoleSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    description: z.string().trim().max(500).optional().nullable(),
    permissions: z
      .array(permissionKeySchema)
      .max(maxRolePermissions)
      .refine(
        (keys) => new Set(keys).size === keys.length,
        "Permissions must not contain duplicates.",
      ),
  })
  .strict();

export const updateRoleSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    description: z.string().trim().max(500).optional().nullable(),
    permissions: z
      .array(permissionKeySchema)
      .max(maxRolePermissions)
      .refine(
        (keys) => new Set(keys).size === keys.length,
        "Permissions must not contain duplicates.",
      )
      .optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Provide at least one field to update.");

