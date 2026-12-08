import { describe, expect, it } from "vitest";
import {
  createRoleSchema,
  createUserSchema,
  resetUserPasswordSchema,
  updateUserSchema,
} from "@/lib/validations/management";
import { allPermissionDefinitions } from "@/lib/permissions/catalog";

const uuid = "11111111-1111-4111-8111-111111111111";

describe("management request validation", () => {
  it("normalizes direct-create email and rejects unknown fields", () => {
    const parsed = createUserSchema.safeParse({
      name: " Sam ",
      email: "SAM@example.com",
      phone: "9876543210",
      password: "Password1!",
      roleId: uuid,
      hotelId: uuid,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.email).toBe("sam@example.com");
    expect(
      createUserSchema.safeParse({
        name: "Sam",
        email: "sam@example.com",
        phone: "9876543210",
        password: "Password1!",
        roleId: uuid,
        hotelId: uuid,
        status: "active",
      }).success,
    ).toBe(false);
  });

  it("requires role and hotel to change together", () => {
    expect(updateUserSchema.safeParse({ status: "suspended" }).success).toBe(true);
    expect(updateUserSchema.safeParse({ roleId: uuid }).success).toBe(false);
    expect(updateUserSchema.safeParse({ roleId: uuid, hotelId: null }).success).toBe(true);
  });

  it("accepts only 10-digit Indian mobile numbers starting with 6-9", () => {
    expect(createUserSchema.safeParse({
      name: "Sam",
      email: "sam@example.com",
      phone: "9876543210",
      password: "Password1!",
      roleId: uuid,
      hotelId: uuid,
    }).success).toBe(true);
    expect(createUserSchema.safeParse({
      name: "Sam",
      email: "sam@example.com",
      phone: "5876543210",
      password: "Password1!",
      roleId: uuid,
      hotelId: uuid,
    }).success).toBe(false);
    expect(updateUserSchema.safeParse({ phone: "987654321" }).success).toBe(false);
  });

  it("validates admin-set passwords using the account password length limits", () => {
    expect(resetUserPasswordSchema.safeParse({ password: "Password1!" }).success).toBe(true);
    expect(resetUserPasswordSchema.safeParse({ password: "Password1" }).success).toBe(false);
    expect(resetUserPasswordSchema.safeParse({ password: "Password 1!" }).success).toBe(false);
    expect(resetUserPasswordSchema.safeParse({ password: "p".repeat(129) }).success).toBe(false);
  });

  it("accepts only known unique role permissions", () => {
    expect(
      createRoleSchema.safeParse({ name: "Front Desk", permissions: ["hotels.view"] }).success,
    ).toBe(true);
    expect(
      createRoleSchema.safeParse({
        name: "Front Desk",
        permissions: ["reservations_check_in.view", "payments_gst_invoices.update"],
      }).success,
    ).toBe(true);
    expect(
      createRoleSchema.safeParse({
        name: "Front Desk",
        permissions: ["reservations_check_in.approve"],
      }).success,
    ).toBe(false);
    expect(
      createRoleSchema.safeParse({ name: "Front Desk", permissions: ["system.root"] }).success,
    ).toBe(false);
    expect(
      createRoleSchema.safeParse({
        name: "Front Desk",
        permissions: ["hotels.view", "hotels.view"],
      }).success,
    ).toBe(false);
  });

  it("accepts the complete sidebar permission set for Super Admin", () => {
    const permissions = allPermissionDefinitions().map((definition) => definition.key);
    expect(permissions).toContain("dashboard.view");
    expect(permissions).toContain("room_categories.delete");
    expect(permissions).toContain("invoice_settings.update");
    expect(permissions).toContain("rooms.view");
    expect(permissions).toContain("room_blocks.update");
    expect(permissions).toContain("ota_sync.export");
    expect(permissions).toContain("room_categories.approve");
    expect(createRoleSchema.safeParse({ name: "Super Admin", permissions }).success).toBe(true);
  });

});
