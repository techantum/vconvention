import {
  navigationGroups,
  settingsNavigationGroup,
  standaloneNavigationItems,
} from "@/lib/navigation/role-management-navigation";

export const PERMISSION_ACTIONS = [
  "view",
  "create",
  "update",
  "delete",
  "approve",
  "export",
] as const;

export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

export const ROLE_MODULE_ACTIONS = ["view", "create", "update", "delete"] as const;

export const FOUNDATION_RESOURCES = [
  "hotels",
  "users",
  "roles",
  "audit_logs",
  "branding",
  "room_categories",
  "rooms",
  "room_blocks",
  "room_availability",
  "ota_sync",
] as const;

export type FoundationResource = (typeof FOUNDATION_RESOURCES)[number];

export const LEGACY_PERMISSION_RESOURCES = [
  "rooms",
  "room_blocks",
  "ota_sync",
  "invoice_settings",
  "service_manager_assignments",
] as const;

export const EXTENDED_ACTION_RESOURCES = [...FOUNDATION_RESOURCES] as const;

export const ROLE_PERMISSION_MODULES = [
  {
    key: "reservations-check-in",
    resource: "reservations_check_in",
    label: "Reservations & Check-In",
  },
  {
    key: "room-operations-audits",
    resource: "room_operations_audits",
    label: "Room Operations & Audits",
  },
  {
    key: "payments-gst-invoices",
    resource: "payments_gst_invoices",
    label: "Payments, GST & Invoices",
  },
] as const;

type SidebarPermissionResource =
  | (typeof navigationGroups)[number]["items"][number]["resource"]
  | (typeof settingsNavigationGroup)["items"][number]["resource"]
  | (typeof standaloneNavigationItems)[number]["resource"];

export type PermissionResource =
  | FoundationResource
  | (typeof ROLE_PERMISSION_MODULES)[number]["resource"]
  | SidebarPermissionResource
  | (typeof LEGACY_PERMISSION_RESOURCES)[number];

const sidebarPermissionResources: PermissionResource[] = [
  ...navigationGroups.flatMap((group) => group.items.map((item) => item.resource)),
  ...settingsNavigationGroup.items.map((item) => item.resource),
  ...standaloneNavigationItems.map((item) => item.resource),
];

export const PERMISSION_RESOURCES = [
  ...new Set<PermissionResource>([
    ...FOUNDATION_RESOURCES,
    ...ROLE_PERMISSION_MODULES.map((module) => module.resource),
    ...sidebarPermissionResources,
    ...LEGACY_PERMISSION_RESOURCES,
  ]),
];

export type PermissionDefinition = {
  key: string;
  resource: PermissionResource;
  action: PermissionAction;
  description: string;
};

export function permissionKey(resource: PermissionResource, action: PermissionAction) {
  return `${resource}.${action}`;
}

const LEGACY_PERMISSION_RESOURCE_ALIASES: Record<string, string> = {
  rooms: "room_inventory",
  room_blocks: "room_availability",
};
const CANONICAL_PERMISSION_RESOURCE_ALIASES: Record<string, string> = {
  room_inventory: "rooms",
  room_availability: "room_blocks",
};

export function permissionKeyAliases(permission: string): string[] {
  const separator = permission.lastIndexOf(".");
  if (separator < 1) return [permission];

  const resource = permission.slice(0, separator);
  const action = permission.slice(separator + 1);
  const aliasResource =
    LEGACY_PERMISSION_RESOURCE_ALIASES[resource] ??
    CANONICAL_PERMISSION_RESOURCE_ALIASES[resource];

  return aliasResource ? [permission, `${aliasResource}.${action}`] : [permission];
}

export function normalizeLegacyPermissionKeys(permissionKeys: readonly string[]): Set<string> {
  return new Set(
    permissionKeys.map((key) => {
      const separator = key.lastIndexOf(".");
      if (separator < 1) return key;
      const resource = key.slice(0, separator);
      const canonicalResource = LEGACY_PERMISSION_RESOURCE_ALIASES[resource];
      return canonicalResource ? `${canonicalResource}${key.slice(separator)}` : key;
    }),
  );
}

export function allPermissionDefinitions(): PermissionDefinition[] {
  return PERMISSION_RESOURCES.flatMap((resource) => {
    const actions = EXTENDED_ACTION_RESOURCES.some((extended) => extended === resource)
      ? PERMISSION_ACTIONS
      : ROLE_MODULE_ACTIONS;
    return actions.map((action) => ({
      key: permissionKey(resource, action),
      resource,
      action,
      description: `${action} ${resource.replaceAll("_", " ")}`,
    }));
  });
}

export const SYSTEM_ROLES = [
  {
    key: "super_admin",
    name: "Super Admin",
    description: "Global access across every hotel organisation.",
    kind: "system" as const,
    isGlobal: true,
    permissions: "all" as const,
  },
  {
    key: "booking_manager",
    name: "Booking Manager",
    description: "Hotel-scoped access prepared for reservation operations.",
    kind: "system" as const,
    isGlobal: false,
    permissions: [
      "hotels.view",
      "users.view",
      "room_categories.view",
      "room_inventory.view",
      "room_availability.view",
      "room_availability.create",
      "room_availability.update",
      "ota_sync.view",
      "ota_sync.update",
      "reservations_check_in.view",
      "reservations_check_in.create",
      "reservations_check_in.update",
      "room_operations_audits.view",
      "payments_gst_invoices.view",
      "payments_gst_invoices.create",
    ],
  },
  {
    key: "service_manager",
    name: "Service Manager",
    description: "Hotel-scoped access prepared for service operations.",
    kind: "system" as const,
    isGlobal: false,
    permissions: [
      "hotels.view",
      "service_manager_assignments.view",
      "service_manager_assignments.create",
      "service_manager_assignments.update",
      "room_categories.view",
      "room_inventory.view",
      "room_inventory.update",
      "room_availability.view",
      "room_availability.create",
      "room_availability.update",
      "reservations_check_in.view",
      "room_operations_audits.view",
      "room_operations_audits.create",
      "room_operations_audits.update",
      "room_operations_audits.delete",
    ],
  },
  {
    key: "accounts_user",
    name: "Accounts User",
    description: "Hotel-scoped access prepared for accounts and audit export.",
    kind: "system" as const,
    isGlobal: false,
    permissions: [
      "hotels.view",
      "room_categories.view",
      "room_inventory.view",
      "room_availability.view",
      "audit_logs.view",
      "audit_logs.export",
      "reservations_check_in.view",
      "payments_gst_invoices.view",
      "payments_gst_invoices.create",
      "payments_gst_invoices.update",
      "payments_gst_invoices.delete",
    ],
  },
] as const;
