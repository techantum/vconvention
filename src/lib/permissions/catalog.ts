export const PERMISSION_ACTIONS = ["view", "create", "update", "delete", "approve", "export"] as const;

export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

export const FOUNDATION_RESOURCES = ["hotels", "users", "roles", "audit_logs", "branding"] as const;

export type FoundationResource = (typeof FOUNDATION_RESOURCES)[number];

export type PermissionDefinition = {
  key: string;
  resource: FoundationResource;
  action: PermissionAction;
  description: string;
};

export function permissionKey(resource: FoundationResource, action: PermissionAction) {
  return `${resource}.${action}`;
}

export function allPermissionDefinitions(): PermissionDefinition[] {
  return FOUNDATION_RESOURCES.flatMap((resource) =>
    PERMISSION_ACTIONS.map((action) => ({
      key: permissionKey(resource, action),
      resource,
      action,
      description: `${action} ${resource.replaceAll("_", " ")}`,
    })),
  );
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
    permissions: ["hotels.view", "users.view"],
  },
  {
    key: "service_manager",
    name: "Service Manager",
    description: "Hotel-scoped access prepared for service operations.",
    kind: "system" as const,
    isGlobal: false,
    permissions: ["hotels.view"],
  },
  {
    key: "accounts_user",
    name: "Accounts User",
    description: "Hotel-scoped access prepared for accounts and audit export.",
    kind: "system" as const,
    isGlobal: false,
    permissions: ["hotels.view", "audit_logs.view", "audit_logs.export"],
  },
] as const;
