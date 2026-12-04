import { z } from "zod";
import {
  allPermissionDefinitions,
  EXTENDED_ACTION_RESOURCES,
  PERMISSION_ACTIONS,
  PERMISSION_RESOURCES,
  ROLE_MODULE_ACTIONS,
} from "@/lib/permissions/catalog";

const maxRolePermissions = allPermissionDefinitions().length;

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

export const resetUserPasswordSchema = z
  .object({
    password: z.string().min(12).max(128),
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

export const acceptInvitationSchema = z.object({
  token: z.string().min(32).max(128),
  password: z.string().min(12).max(128),
});
