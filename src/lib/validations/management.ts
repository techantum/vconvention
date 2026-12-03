import { z } from "zod";
import { PERMISSION_ACTIONS, FOUNDATION_RESOURCES } from "@/lib/permissions/catalog";

const permissionKeySchema = z.string().refine((value) => {
  const [resource, action, ...extra] = value.split(".");
  return (
    extra.length === 0 &&
    FOUNDATION_RESOURCES.some((candidate) => candidate === resource) &&
    PERMISSION_ACTIONS.some((candidate) => candidate === action)
  );
}, "Unknown permission.");

export const createUserSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    email: z.email().trim().toLowerCase(),
    phone: z.string().trim().max(40).optional().nullable(),
    roleId: z.uuid(),
    hotelId: z.uuid().nullable(),
  })
  .strict();

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    phone: z.string().trim().max(40).optional().nullable(),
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

export const createRoleSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    description: z.string().trim().max(500).optional().nullable(),
    permissions: z
      .array(permissionKeySchema)
      .max(200)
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
      .max(200)
      .refine(
        (keys) => new Set(keys).size === keys.length,
        "Permissions must not contain duplicates.",
      )
      .optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Provide at least one field to update.");

export const acceptInvitationSchema = z.object({
  token: z.string().min(32).max(128),
  password: z.string().min(12).max(128),
});
