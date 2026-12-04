import { describe, expect, it } from "vitest";
import {
  accessContextFromRows,
  hasPermission,
  hotelIdsForPermission,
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
  });
});
