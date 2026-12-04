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

export const FOUNDATION_RESOURCES = ["hotels", "users", "roles", "audit_logs", "branding"] as const;

export type FoundationResource = (typeof FOUNDATION_RESOURCES)[number];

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

export const PERMISSION_RESOURCES = [
  ...FOUNDATION_RESOURCES,
  ...ROLE_PERMISSION_MODULES.map((module) => module.resource),
] as const;

export type PermissionResource = (typeof PERMISSION_RESOURCES)[number];

export type PermissionDefinition = {
  key: string;
  resource: PermissionResource;
  action: PermissionAction;
  description: string;
};

export function permissionKey(resource: PermissionResource, action: PermissionAction) {
  return `${resource}.${action}`;
}

export function allPermissionDefinitions(): PermissionDefinition[] {
  return PERMISSION_RESOURCES.flatMap((resource) => {
    const actions = ROLE_PERMISSION_MODULES.some((module) => module.resource === resource)
      ? ROLE_MODULE_ACTIONS
      : PERMISSION_ACTIONS;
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
