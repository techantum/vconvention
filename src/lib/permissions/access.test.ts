import { describe, expect, it } from "vitest";
import {
  accessContextFromRows,
  hasPublicPermission,
  hasPermission,
  hotelIdsForPermission,
  toPublicAccess,
} from "@/lib/permissions/access";

const hotelA = "11111111-1111-1111-1111-111111111111";
const hotelB = "22222222-2222-2222-2222-222222222222";

describe("hotel access", () => {
  it("gives an active super admin every hotel for a granted permission", () => {
    const context = accessContextFromRows("user-1", [
      {
        accountStatus: "active",
        hotelId: null,
        roleKey: "super_admin",
        roleName: "Super Admin",
        isGlobalRole: true,
        permissionKey: "hotels.view",
      },
    ]);

    expect(context).not.toBeNull();
    expect(toPublicAccess(context!).isSuperAdmin).toBe(true);
    expect(hotelIdsForPermission(context!, "hotels.view")).toBe("all");
    expect(hasPermission(context!, "hotels.view", hotelB)).toBe(true);
  });

  it("allows a globally assigned super admin every permission", () => {
    const context = accessContextFromRows("user-1", [
      {
        accountStatus: "active",
        hotelId: null,
        roleKey: "super_admin",
        roleName: "Super Admin",
        isGlobalRole: true,
        permissionKey: "roles.view",
      },
    ]);

    expect(hasPermission(context!, "payments_gst_invoices.delete", hotelB)).toBe(true);
    expect(hotelIdsForPermission(context!, "payments_gst_invoices.delete")).toBe("all");
  });

  it("keeps a hotel role inside that hotel", () => {
    const context = accessContextFromRows("user-2", [
      {
        accountStatus: "active",
        hotelId: hotelA,
        roleKey: "booking_manager",
        roleName: "Booking Manager",
        isGlobalRole: false,
        permissionKey: "hotels.view",
      },
    ]);

    expect(hasPermission(context!, "hotels.view", hotelA)).toBe(true);
    expect(hasPermission(context!, "hotels.view", hotelB)).toBe(false);
    expect(hasPermission(context!, "hotels.update", hotelA)).toBe(false);
    expect(hotelIdsForPermission(context!, "hotels.view")).toEqual([hotelA]);
  });

  it("does not treat a global role assigned to one hotel as global access", () => {
    const context = accessContextFromRows("user-3", [
      {
        accountStatus: "active",
        hotelId: hotelA,
        roleKey: "super_admin",
        roleName: "Super Admin",
        isGlobalRole: true,
        permissionKey: "hotels.view",
      },
    ]);

    expect(hotelIdsForPermission(context!, "hotels.view")).toEqual([hotelA]);
    expect(hasPermission(context!, "hotels.view", hotelB)).toBe(false);
  });

  it("denies suspended and invited accounts", () => {
    for (const accountStatus of ["suspended", "invited"] as const) {
      const context = accessContextFromRows("user-4", [
        {
          accountStatus,
          hotelId: null,
          roleKey: "super_admin",
          roleName: "Super Admin",
          isGlobalRole: true,
          permissionKey: "hotels.view",
        },
      ]);

      expect(hasPermission(context!, "hotels.view", hotelA)).toBe(false);
      expect(hotelIdsForPermission(context!, "hotels.view")).toEqual([]);
    }
  });

  it("unions permissions from multiple roles at the same hotel", () => {
    const context = accessContextFromRows("user-5", [
      {
        accountStatus: "active",
        hotelId: hotelA,
        roleKey: "service_manager",
        roleName: "Service Manager",
        isGlobalRole: false,
        permissionKey: "hotels.view",
      },
      {
        accountStatus: "active",
        hotelId: hotelA,
        roleKey: "accounts_user",
        roleName: "Accounts User",
        isGlobalRole: false,
        permissionKey: "audit_logs.export",
      },
    ]);

    expect(hasPermission(context!, "hotels.view", hotelA)).toBe(true);
    expect(hasPermission(context!, "audit_logs.export", hotelA)).toBe(true);
    expect(hasPermission(context!, "audit_logs.export", hotelB)).toBe(false);
    expect(toPublicAccess(context!).permissions).toEqual(["audit_logs.export", "hotels.view"]);
  });

  it("publishes only assigned permissions and does not elevate global roles to Super Admin", () => {
    const context = accessContextFromRows("user-8", [
      {
        accountStatus: "active",
        hotelId: null,
        roleKey: "global_auditor",
        roleName: "Global Auditor",
        isGlobalRole: true,
        permissionKey: "audit_logs.view",
      },
    ]);

    expect(toPublicAccess(context!)).toMatchObject({
      isSuperAdmin: false,
      permissions: ["audit_logs.view"],
      roles: [{ key: "global_auditor", scope: "global" }],
    });
    expect(hasPublicPermission(toPublicAccess(context!), "audit_logs.view")).toBe(true);
    expect(hasPublicPermission(toPublicAccess(context!), "users.update")).toBe(false);
  });

  it("checks hotel-scoped update permissions only for assigned hotels", () => {
    const context = accessContextFromRows("user-10", [
      {
        accountStatus: "active",
        hotelId: hotelA,
        roleKey: "service_manager",
        roleName: "Service Manager",
        isGlobalRole: false,
        permissionKey: "room_inventory.update",
      },
    ]);

    const publicAccess = toPublicAccess(context!);
    expect(hasPublicPermission(publicAccess, "rooms.update", hotelA)).toBe(true);
    expect(hasPublicPermission(publicAccess, "rooms.update", hotelB)).toBe(false);
    expect(hasPublicPermission(publicAccess, "rooms.update")).toBe(false);
  });

  it("does not publish permissions for an inactive account", () => {
    const context = accessContextFromRows("user-9", [
      {
        accountStatus: "suspended",
        hotelId: null,
        roleKey: "super_admin",
        roleName: "Super Admin",
        isGlobalRole: true,
        permissionKey: "hotels.view",
      },
    ]);

    expect(toPublicAccess(context!)).toMatchObject({
      isSuperAdmin: false,
      permissions: [],
    });
  });

  it("treats legacy room permissions as aliases of their visible role modules", () => {
    const context = accessContextFromRows("user-6", [
      {
        accountStatus: "active",
        hotelId: hotelA,
        roleKey: "service_manager",
        roleName: "Service Manager",
        isGlobalRole: false,
        permissionKey: "rooms.view",
      },
      {
        accountStatus: "active",
        hotelId: hotelA,
        roleKey: "service_manager",
        roleName: "Service Manager",
        isGlobalRole: false,
        permissionKey: "room_blocks.create",
      },
    ]);

    expect(hasPermission(context!, "room_inventory.view", hotelA)).toBe(true);
    expect(hasPermission(context!, "room_availability.create", hotelA)).toBe(true);
    expect(hotelIdsForPermission(context!, "room_inventory.view")).toEqual([hotelA]);
    expect(hasPermission(context!, "room_availability.view", hotelB)).toBe(false);

    const canonicalContext = accessContextFromRows("user-7", [
      {
        accountStatus: "active",
        hotelId: hotelA,
        roleKey: "service_manager",
        roleName: "Service Manager",
        isGlobalRole: false,
        permissionKey: "room_inventory.view",
      },
      {
        accountStatus: "active",
        hotelId: hotelA,
        roleKey: "service_manager",
        roleName: "Service Manager",
        isGlobalRole: false,
        permissionKey: "room_availability.create",
      },
    ]);

    expect(hasPermission(canonicalContext!, "rooms.view", hotelA)).toBe(true);
    expect(hasPermission(canonicalContext!, "room_blocks.create", hotelA)).toBe(true);
    expect(hotelIdsForPermission(canonicalContext!, "rooms.view")).toEqual([hotelA]);
  });
});
