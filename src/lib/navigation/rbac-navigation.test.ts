import { describe, expect, it } from "vitest";
import {
  canAccessDashboardPath,
  canViewNavResource,
  filterAllNavigationByAccess,
  getAllowedHrefSet,
  resolveActiveNavHref,
} from "./rbac-navigation";

describe("rbac-navigation", () => {
  it("grants full sidebar access only to Super Admin users", () => {
    const result = filterAllNavigationByAccess({
      isSuperAdmin: true,
      permissions: [],
    });
    expect(result.groups.length).toBeGreaterThanOrEqual(8);
    expect(result.standalone).toHaveLength(1);
    expect(result.settingsGroup?.items.some((i) => i.href === "/dashboard/dropdown-settings")).toBe(
      true,
    );
    expect(
      getAllowedHrefSet({
        isSuperAdmin: true,
        permissions: [],
      }),
    ).toBeNull();
  });

  it("keeps global roles limited to their assigned permissions", () => {
    const access = {
      isSuperAdmin: false,
      permissions: ["room_categories.view"],
    };

    const result = filterAllNavigationByAccess(access);
    expect(result.groups.flatMap((group) => group.items.map((item) => item.href))).toEqual([
      "/dashboard/room-categories",
    ]);
    expect(getAllowedHrefSet(access)).toEqual(new Set(["/dashboard/room-categories"]));
  });

  it("keeps legacy inventory and availability permissions scoped to their matching modules", () => {
    const restricted = filterAllNavigationByAccess({
      isSuperAdmin: false,
      permissions: ["rooms.view", "dropdown_settings.view"],
    });

    expect(restricted.groups).toHaveLength(1);
    expect(restricted.groups[0]?.id).toBe("hotel-management");
    expect(restricted.groups[0]?.items.map((i) => i.href)).toEqual(["/dashboard/room-inventory"]);

    // Branding hidden without branding.view
    expect(restricted.standalone).toHaveLength(0);

    // Settings only shows Dropdown Settings
    expect(restricted.settingsGroup?.items.map((i) => i.href)).toEqual([
      "/dashboard/dropdown-settings",
    ]);

    expect(
      canViewNavResource("users", {
        isSuperAdmin: false,
        permissions: ["rooms.view"],
      }),
    ).toBe(false);
  });

  it("shows Room Availability only for its own permission or legacy room-block permission", () => {
    expect(
      canViewNavResource("room_availability", {
        isSuperAdmin: false,
        permissions: ["rooms.view"],
      }),
    ).toBe(false);
    expect(
      canViewNavResource("room_availability", {
        isSuperAdmin: false,
        permissions: ["room_blocks.view"],
      }),
    ).toBe(true);
    expect(
      canViewNavResource("room_availability", {
        isSuperAdmin: false,
        permissions: ["room_availability.view"],
      }),
    ).toBe(true);
  });

  it("hides all groups when user has no view permissions", () => {
    const none = filterAllNavigationByAccess({
      isSuperAdmin: false,
      permissions: [],
    });
    expect(none.groups).toHaveLength(0);
    expect(none.standalone).toHaveLength(0);
    expect(none.settingsGroup).toBeNull();
  });

  it("maps sub-routes to their parent sidebar href", () => {
    expect(resolveActiveNavHref("/dashboard/add-room")).toBe("/dashboard/room-inventory");
    expect(resolveActiveNavHref("/dashboard/edit-room")).toBe("/dashboard/room-inventory");
    expect(resolveActiveNavHref("/dashboard/hotels-organisations/add")).toBe(
      "/dashboard/hotels-organisations",
    );
    expect(resolveActiveNavHref("/dashboard/add-edit-room-category")).toBe(
      "/dashboard/room-categories",
    );
    expect(resolveActiveNavHref("/dashboard/add-edit-user")).toBe("/dashboard/all-users");
    expect(resolveActiveNavHref("/dashboard/users/create")).toBe("/dashboard/all-users");
    expect(resolveActiveNavHref("/dashboard/users/user-123/edit")).toBe("/dashboard/all-users");
    expect(resolveActiveNavHref("/dashboard/record-payment")).toBe(
      "/dashboard/payment-transactions",
    );
    expect(resolveActiveNavHref("/dashboard/edit-invoice")).toBe("/dashboard/invoices");
    expect(resolveActiveNavHref("/dashboard/generate-invoice")).toBe("/dashboard/invoices");
    expect(resolveActiveNavHref("/dashboard/room-categories/create")).toBe(
      "/dashboard/room-categories",
    );
    expect(resolveActiveNavHref("/dashboard/room-categories/edit")).toBe(
      "/dashboard/room-categories",
    );
  });

  it("blocks direct access to routes without view permission", () => {
    const access = {
      isSuperAdmin: false,
      permissions: ["room_inventory.view", "room_inventory.create"],
    };

    expect(canAccessDashboardPath("/dashboard", access)).toBe(true);
    expect(canAccessDashboardPath("/dashboard/room-inventory", access)).toBe(true);
    expect(canAccessDashboardPath("/dashboard/add-room", access)).toBe(true);
    expect(canAccessDashboardPath("/dashboard/add-edit-room", access)).toBe(true);
    expect(canAccessDashboardPath("/dashboard/edit-room", access)).toBe(false);
    expect(canAccessDashboardPath("/dashboard/branding", access)).toBe(false);
    expect(canAccessDashboardPath("/dashboard/gst-reports", access)).toBe(false);
    expect(canAccessDashboardPath("/dashboard/all-users", access)).toBe(false);
    expect(canAccessDashboardPath("/dashboard/users/create", access)).toBe(false);
    expect(canAccessDashboardPath("/dashboard/edit-guest/g1", access)).toBe(false);
    expect(canAccessDashboardPath("/dashboard/branding", { isSuperAdmin: true, permissions: [] })).toBe(
      true,
    );
  });
});
