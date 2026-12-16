import { describe, expect, it } from "vitest";
import type { AccessContext } from "./access";
import {
  canAssignRoleAtScope,
  canCreateRoleDefinition,
  canGrantPermissionsAtScope,
  canManageTargetUser,
  canUpdateRoleDefinition,
  canViewManagedUser,
  filterVisibleAssignments,
  isSuperAdminAccess,
  type ManagedUserAssignmentTarget,
} from "./user-management-policy";

const HOTEL_A = "11111111-1111-1111-1111-111111111111";
const HOTEL_B = "22222222-2222-2222-2222-222222222222";

const superAdminActor: AccessContext = {
  userId: "sa-1",
  accountStatus: "active",
  assignments: [
    {
      hotelId: null,
      roleKey: "super_admin",
      roleName: "Super Admin",
      isGlobalRole: true,
      permissions: [],
    },
  ],
};

const hotelAManager: AccessContext = {
  userId: "mgr-a",
  accountStatus: "active",
  assignments: [
    {
      hotelId: HOTEL_A,
      roleKey: "service_manager",
      roleName: "Service Manager",
      isGlobalRole: false,
      permissions: ["users.view", "users.create", "users.update", "rooms.view"],
    },
  ],
};

const globalUserManager: AccessContext = {
  userId: "global-mgr",
  accountStatus: "active",
  assignments: [
    {
      hotelId: null,
      roleKey: "ops_admin",
      roleName: "Ops Admin",
      isGlobalRole: true,
      permissions: ["users.view", "users.create", "users.update", "rooms.view"],
    },
  ],
};

const superAdminTarget: ManagedUserAssignmentTarget[] = [
  { roleKey: "super_admin", isGlobal: true, hotelId: null, permissionKeys: ["users.view", "roles.update"] },
];

const hotelAStaffTarget: ManagedUserAssignmentTarget[] = [
  { roleKey: "staff", isGlobal: false, hotelId: HOTEL_A, permissionKeys: ["rooms.view"] },
];

const hotelBStaffTarget: ManagedUserAssignmentTarget[] = [
  { roleKey: "staff", isGlobal: false, hotelId: HOTEL_B, permissionKeys: ["rooms.view"] },
];

const higherPrivilegeHotelATarget: ManagedUserAssignmentTarget[] = [
  {
    roleKey: "finance_mgr",
    isGlobal: false,
    hotelId: HOTEL_A,
    permissionKeys: ["rooms.view", "invoices.delete"],
  },
];

describe("user-management-policy", () => {
  it("recognizes global Super Admin across all hotels", () => {
    expect(isSuperAdminAccess(superAdminActor)).toBe(true);
    expect(canViewManagedUser(superAdminActor, hotelAStaffTarget)).toBe(true);
    expect(canViewManagedUser(superAdminActor, hotelBStaffTarget)).toBe(true);
    expect(canViewManagedUser(superAdminActor, superAdminTarget)).toBe(true);
    expect(canManageTargetUser(superAdminActor, hotelAStaffTarget)).toBe(true);
    expect(canManageTargetUser(superAdminActor, hotelBStaffTarget)).toBe(true);
    expect(canManageTargetUser(superAdminActor, superAdminTarget)).toBe(true);
  });

  it("isolates hotel-scoped managers to their own hotel on view", () => {
    expect(canViewManagedUser(hotelAManager, hotelAStaffTarget)).toBe(true);
    expect(canViewManagedUser(hotelAManager, hotelBStaffTarget)).toBe(false);
    expect(canViewManagedUser(hotelAManager, superAdminTarget)).toBe(false);
    expect(canViewManagedUser(hotelAManager, [])).toBe(false);

    const multiHotel = [...hotelAStaffTarget, ...hotelBStaffTarget];
    expect(filterVisibleAssignments(hotelAManager, multiHotel)).toEqual(hotelAStaffTarget);
  });

  it("blocks hotel-scoped managers from managing other hotels, global users, or higher-privileged users", () => {
    expect(canManageTargetUser(hotelAManager, hotelAStaffTarget)).toBe(true);
    expect(canManageTargetUser(hotelAManager, hotelBStaffTarget)).toBe(false);
    expect(canManageTargetUser(hotelAManager, superAdminTarget)).toBe(false);
    expect(canManageTargetUser(hotelAManager, higherPrivilegeHotelATarget)).toBe(false);
    expect(canManageTargetUser(hotelAManager, [...hotelAStaffTarget, ...hotelBStaffTarget])).toBe(
      false,
    );
  });

  it("blocks non-Super-Admin global managers from managing Super Admin or higher-privileged targets", () => {
    expect(canManageTargetUser(globalUserManager, hotelAStaffTarget)).toBe(true);
    expect(canManageTargetUser(globalUserManager, hotelBStaffTarget)).toBe(true);
    expect(canManageTargetUser(globalUserManager, superAdminTarget)).toBe(false);
    expect(canManageTargetUser(globalUserManager, higherPrivilegeHotelATarget)).toBe(false);
  });

  it("enforces single global Super Admin scope and prevents cross-hotel role assignment", () => {
    expect(
      canAssignRoleAtScope(
        superAdminActor,
        "users.create",
        { key: "super_admin", isGlobal: true },
        null,
      ),
    ).toBe(true);
    expect(
      canAssignRoleAtScope(
        superAdminActor,
        "users.create",
        { key: "super_admin", isGlobal: true },
        HOTEL_A,
      ),
    ).toBe(false);
    expect(
      canAssignRoleAtScope(
        globalUserManager,
        "users.create",
        { key: "super_admin", isGlobal: true },
        null,
      ),
    ).toBe(false);
    expect(
      canAssignRoleAtScope(hotelAManager, "users.create", { key: "staff", isGlobal: false }, HOTEL_A),
    ).toBe(true);
    expect(
      canAssignRoleAtScope(hotelAManager, "users.create", { key: "staff", isGlobal: false }, HOTEL_B),
    ).toBe(false);
    expect(
      canAssignRoleAtScope(hotelAManager, "users.create", { key: "ops_admin", isGlobal: true }, null),
    ).toBe(false);
  });

  it("enforces permission grant scope per hotel", () => {
    expect(canGrantPermissionsAtScope(hotelAManager, ["rooms.view"], HOTEL_A)).toBe(true);
    expect(canGrantPermissionsAtScope(hotelAManager, ["rooms.view"], HOTEL_B)).toBe(false);
    expect(canGrantPermissionsAtScope(hotelAManager, ["rooms.view"], null)).toBe(false);
    expect(canGrantPermissionsAtScope(hotelAManager, ["invoices.delete"], HOTEL_A)).toBe(false);
  });

  it("restricts platform role creation and updates to global role managers within their permission ceiling", () => {
    const hotelRoleManager: AccessContext = {
      userId: "hotel-role-mgr",
      accountStatus: "active",
      assignments: [
        {
          hotelId: HOTEL_A,
          roleKey: "custom_mgr",
          roleName: "Custom Manager",
          isGlobalRole: false,
          permissions: ["roles.view", "roles.create", "roles.update", "rooms.view"],
        },
      ],
    };
    const globalRoleManager: AccessContext = {
      userId: "global-role-mgr",
      accountStatus: "active",
      assignments: [
        {
          hotelId: null,
          roleKey: "global_ops",
          roleName: "Global Ops",
          isGlobalRole: true,
          permissions: ["roles.view", "roles.create", "roles.update", "rooms.view"],
        },
      ],
    };

    // Hotel-scoped managers cannot create or update shared platform roles.
    expect(canCreateRoleDefinition(hotelRoleManager, ["rooms.view"])).toBe(false);
    expect(
      canUpdateRoleDefinition(
        hotelRoleManager,
        { key: "service_manager", isGlobal: false, existingPermissions: ["rooms.view"] },
        ["rooms.view"],
      ),
    ).toBe(false);

    // Global role manager can create/update roles within their own permissions, but not higher-privileged roles or Super Admin.
    expect(canCreateRoleDefinition(globalRoleManager, ["rooms.view"])).toBe(true);
    expect(canCreateRoleDefinition(globalRoleManager, ["invoices.delete"])).toBe(false);
    expect(
      canUpdateRoleDefinition(
        globalRoleManager,
        { key: "service_manager", isGlobal: false, existingPermissions: ["rooms.view"] },
        [],
      ),
    ).toBe(true);
    expect(
      canUpdateRoleDefinition(
        globalRoleManager,
        { key: "accounts_user", isGlobal: false, existingPermissions: ["rooms.view", "invoices.delete"] },
        [],
      ),
    ).toBe(false);
    expect(
      canUpdateRoleDefinition(
        globalRoleManager,
        { key: "super_admin", isGlobal: true, existingPermissions: [] },
      ),
    ).toBe(false);

    // Super Admin can create/update any non-super_admin role, never super_admin itself.
    expect(canCreateRoleDefinition(superAdminActor, ["invoices.delete"])).toBe(true);
    expect(
      canUpdateRoleDefinition(
        superAdminActor,
        { key: "accounts_user", isGlobal: false, existingPermissions: ["invoices.delete"] },
        ["rooms.view"],
      ),
    ).toBe(true);
    expect(
      canUpdateRoleDefinition(
        superAdminActor,
        { key: "super_admin", isGlobal: true, existingPermissions: [] },
      ),
    ).toBe(false);
  });
});
