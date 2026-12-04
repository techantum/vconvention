import { describe, expect, it } from "vitest";
import {
  acceptInvitationSchema,
  createRoleSchema,
  createUserSchema,
  updateUserSchema,
} from "@/lib/validations/management";

const uuid = "11111111-1111-4111-8111-111111111111";

describe("management request validation", () => {
  it("normalizes invited email and rejects unknown fields", () => {
    const parsed = createUserSchema.safeParse({
      name: " Sam ",
      email: "SAM@example.com",
      roleId: uuid,
      hotelId: uuid,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.email).toBe("sam@example.com");
    expect(
      createUserSchema.safeParse({
        name: "Sam",
        email: "sam@example.com",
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

  it("requires a sufficiently long password for invitation acceptance", () => {
    expect(
      acceptInvitationSchema.safeParse({ token: "x".repeat(32), password: "twelve chars" }).success,
    ).toBe(true);
    expect(
      acceptInvitationSchema.safeParse({ token: "x".repeat(32), password: "short" }).success,
    ).toBe(false);
  });
});
