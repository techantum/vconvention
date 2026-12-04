import { describe, expect, it } from "vitest";
import {
  canViewNavResource,
  filterAllNavigationByAccess,
  getAllowedHrefSet,
  resolveActiveNavHref,
} from "./rbac-navigation";

describe("rbac-navigation", () => {
  it("grants full sidebar access to globalAccess / super_admin users", () => {
    const result = filterAllNavigationByAccess({
      globalAccess: true,
      permissions: [],
      roleKeys: ["super_admin"],
    });
    expect(result.groups.length).toBeGreaterThanOrEqual(8);
    expect(result.standalone).toHaveLength(1);
    expect(result.settingsGroup?.items.some((i) => i.href === "/dashboard/dropdown-settings")).toBe(
      true,
    );
    expect(
      getAllowedHrefSet({
        globalAccess: true,
        permissions: [],
        roleKeys: ["super_admin"],
      }),
    ).toBeNull();
  });

  it("filters sidebar groups, items, standalone Branding, and Settings by .view permissions", () => {
    const restricted = filterAllNavigationByAccess({
      globalAccess: false,
      permissions: ["rooms.view", "dropdown_settings.view"],
      roleKeys: ["front_desk"],
    });

    // Only Hotel Management (Room Inventory + Room Availability via legacy rooms.view alias) should appear
    expect(restricted.groups).toHaveLength(1);
    expect(restricted.groups[0]?.id).toBe("hotel-management");
    expect(restricted.groups[0]?.items.map((i) => i.href)).toEqual([
      "/dashboard/room-inventory",
      "/dashboard/room-availability",
    ]);

    // Branding hidden without branding.view
    expect(restricted.standalone).toHaveLength(0);

    // Settings only shows Dropdown Settings
    expect(restricted.settingsGroup?.items.map((i) => i.href)).toEqual([
      "/dashboard/dropdown-settings",
    ]);

    expect(
      canViewNavResource("users", {
        globalAccess: false,
        permissions: ["rooms.view"],
      }),
    ).toBe(false);
  });

  it("hides all groups when user has no view permissions", () => {
    const none = filterAllNavigationByAccess({
      globalAccess: false,
      permissions: [],
      roleKeys: ["guest"],
    });
    expect(none.groups).toHaveLength(0);
    expect(none.standalone).toHaveLength(0);
    expect(none.settingsGroup).toBeNull();
  });

  it("maps sub-routes to their parent sidebar href", () => {
    expect(resolveActiveNavHref("/dashboard/add-room")).toBe("/dashboard/room-inventory");
    expect(resolveActiveNavHref("/dashboard/edit-room")).toBe("/dashboard/room-inventory");
    expect(resolveActiveNavHref("/dashboard/hotels-organisations/create")).toBe(
      "/dashboard/hotels-organisations",
    );
    expect(resolveActiveNavHref("/dashboard/add-edit-room-category")).toBe(
      "/dashboard/room-categories",
    );
    expect(resolveActiveNavHref("/dashboard/add-edit-user")).toBe("/dashboard/all-users");
  });
});
