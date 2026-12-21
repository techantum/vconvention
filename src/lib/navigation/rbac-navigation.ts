import { permissionKeyAliases } from "@/lib/permissions/catalog";
import {
  navigationGroups,
  settingsNavigationGroup,
  standaloneNavigationItems,
  type IconName,
  type NavigationGroup,
  type NavigationItem,
} from "./role-management-navigation";

export type SidebarAccessProfile = {
  isSuperAdmin: boolean;
  permissions: readonly string[];
};

export type StandaloneNavigationItem = {
  label: string;
  href: string;
  resource: string;
  icon: IconName;
};

const RESOURCE_ALIAS_PERMISSIONS: Record<string, readonly string[]> = {
  room_inventory: ["room_inventory.view", "rooms.view"],
  room_availability: ["room_availability.view", "room_blocks.view"],
  availability_sync: ["availability_sync.view", "ota_sync.view"],
  sync_monitor: ["sync_monitor.view", "ota_sync.view"],
  gst_config: ["gst_config.view", "invoice_settings.view"],
  invoices: ["invoices.view", "payments_gst_invoices.view"],
  payment_transactions: ["payment_transactions.view", "payments_gst_invoices.view"],
  edc_payments: ["edc_payments.view", "payments_gst_invoices.view"],
  cash_collections: ["cash_collections.view", "payments_gst_invoices.view"],
  outstanding_payments: [
    "outstanding_payments.view",
    "payments_gst_invoices.view",
    "payment_transactions.view",
    "invoices.view",
  ],
  room_assets_amenities: ["room_assets_amenities.view", "room_operations_audits.view"],
  room_inspections: ["room_inspections.view", "room_operations_audits.view"],
  asset_checklists: ["asset_checklists.view", "room_operations_audits.view"],
  amenity_checklists: ["amenity_checklists.view", "room_operations_audits.view"],
  room_readiness: ["room_readiness.view", "room_operations_audits.view"],
  misc_charges: ["misc_charges.view", "room_operations_audits.view"],
};

const ROUTE_PARENT_HREF_MAP: Record<string, string> = {
  "/dashboard/add-room": "/dashboard/room-inventory",
  "/dashboard/edit-room": "/dashboard/room-inventory",
  "/dashboard/add-edit-room": "/dashboard/room-inventory",
  "/dashboard/add-edit-room-category": "/dashboard/room-categories",
  "/dashboard/add-edit-user": "/dashboard/all-users",
  "/dashboard/users/create": "/dashboard/all-users",
  "/dashboard/add-edit-role-and-permissions": "/dashboard/roles-permissions",
  "/dashboard/add-edit-asset-and-amenity": "/dashboard/room-assets-amenities",
  "/dashboard/add-edit-room-and-rate-mapping": "/dashboard/room-rate-mapping",
  "/dashboard/add-edit-guest": "/dashboard/guest-management",
  "/dashboard/add-guest": "/dashboard/guest-management",
  "/dashboard/edit-guest": "/dashboard/guest-management",
  "/dashboard/generate-edit-invoice": "/dashboard/invoices",
  "/dashboard/edit-invoice": "/dashboard/invoices",
  "/dashboard/generate-invoice": "/dashboard/invoices",
  "/dashboard/add-edit-channel-connection": "/dashboard/channel-connections",
  "/dashboard/add-edit-rate-plan": "/dashboard/room-pricing",
  "/dashboard/add-edit-miscellaneous-charge": "/dashboard/misc-charges",
  "/dashboard/add-service-assignment": "/dashboard/service-manager-assignments",
  "/dashboard/edit-service-assignment": "/dashboard/service-manager-assignments",
  "/dashboard/add-edit-service-assignment": "/dashboard/service-manager-assignments",
  "/dashboard/record-edit-payment": "/dashboard/payment-transactions",
  "/dashboard/record-payment": "/dashboard/payment-transactions",
  "/dashboard/schedule-edit-inspection": "/dashboard/room-inspections",
  "/dashboard/room-inspection-form": "/dashboard/room-inspections",
  "/dashboard/add-reservation": "/dashboard/all-reservations",
  "/dashboard/edit-reservation": "/dashboard/all-reservations",
  "/dashboard/reservation-payments": "/dashboard/all-reservations",
  "/dashboard/add-edit-reservation": "/dashboard/all-reservations",
  "/dashboard/add-edit-stay-extension": "/dashboard/stay-extensions",
  "/dashboard/invoice-settings": "/dashboard/gst-config",
};

export function resolveActiveNavHref(pathname: string): string {
  const normalized = pathname.replace(/\/+$/, "") || "/dashboard";
  if (ROUTE_PARENT_HREF_MAP[normalized]) {
    return ROUTE_PARENT_HREF_MAP[normalized];
  }
  if (normalized.startsWith("/dashboard/hotels-organisations/")) {
    return "/dashboard/hotels-organisations";
  }
  if (normalized.startsWith("/dashboard/users/")) {
    return "/dashboard/all-users";
  }
  if (normalized.startsWith("/dashboard/roles-permissions/")) {
    return "/dashboard/roles-permissions";
  }
  if (normalized.startsWith("/dashboard/edit-guest/")) {
    return "/dashboard/guest-management";
  }
  if (normalized.startsWith("/dashboard/misc-charges/")) {
    return "/dashboard/misc-charges";
  }
  if (normalized.startsWith("/dashboard/room-assets-amenities/")) {
    return "/dashboard/room-assets-amenities";
  }
  if (normalized.startsWith("/dashboard/room-categories/")) {
    return "/dashboard/room-categories";
  }
  if (normalized.startsWith("/dashboard/room-pricing/")) {
    return "/dashboard/room-pricing";
  }
  if (normalized.startsWith("/dashboard/room-inventory/")) {
    return "/dashboard/room-inventory";
  }
  if (normalized.startsWith("/dashboard/room-availability/")) {
    return "/dashboard/room-availability";
  }
  if (normalized.startsWith("/dashboard/check-ins/")) {
    return "/dashboard/check-ins";
  }
  if (normalized.startsWith("/dashboard/checkouts/")) {
    return "/dashboard/checkouts";
  }
  if (normalized.startsWith("/dashboard/ota-reservations/")) {
    return "/dashboard/ota-reservations";
  }
  if (normalized.startsWith("/dashboard/channel-connections/")) {
    return "/dashboard/channel-connections";
  }
  if (normalized.startsWith("/dashboard/room-rate-mapping/")) {
    return "/dashboard/room-rate-mapping";
  }
  if (normalized.startsWith("/dashboard/dropdown-settings/")) {
    return "/dashboard/dropdown-settings";
  }
  if (normalized.startsWith("/dashboard/employee-management/")) {
    return "/dashboard/employee-management";
  }
  if (normalized.startsWith("/dashboard/stay-extensions/")) {
    return "/dashboard/stay-extensions";
  }
  if (normalized.startsWith("/dashboard/room-inspections/")) {
    return "/dashboard/room-inspections";
  }
  if (normalized === "/role-management" || normalized.startsWith("/role-management/")) {
    return "/dashboard/roles-permissions";
  }
  return normalized;
}

export function isSuperAdminAccess(access: SidebarAccessProfile): boolean {
  return access.isSuperAdmin;
}

export function canViewNavResource(resource: string, access: SidebarAccessProfile | null): boolean {
  if (!access) return true;
  if (isSuperAdminAccess(access)) return true;

  const permissionSet = new Set(access.permissions);
  const candidates = RESOURCE_ALIAS_PERMISSIONS[resource] ?? [`${resource}.view`];
  return candidates.some((key) => permissionSet.has(key));
}

export function filterNavigationGroupByAccess(
  group: NavigationGroup,
  access: SidebarAccessProfile | null,
): NavigationGroup | null {
  const visibleItems = group.items.filter((item) => canViewNavResource(item.resource, access));
  if (visibleItems.length === 0) return null;
  return {
    ...group,
    items: visibleItems,
  };
}

export function filterAllNavigationByAccess(access: SidebarAccessProfile | null): {
  groups: NavigationGroup[];
  standalone: StandaloneNavigationItem[];
  settingsGroup: NavigationGroup | null;
} {
  const groups = navigationGroups
    .map((group) => filterNavigationGroupByAccess(group, access))
    .filter((group): group is NavigationGroup => group !== null);

  const standalone = standaloneNavigationItems.filter((item) =>
    canViewNavResource(item.resource, access),
  );

  const settingsGroup = filterNavigationGroupByAccess(settingsNavigationGroup, access);

  return { groups, standalone, settingsGroup };
}

export function findGroupIdForHref(
  href: string,
  groups: readonly NavigationGroup[],
  settingsGroup: NavigationGroup | null,
): string | null {
  const resolved = resolveActiveNavHref(href);
  const allGroups = settingsGroup ? [...groups, settingsGroup] : [...groups];
  for (const group of allGroups) {
    if (group.items.some((item: NavigationItem) => item.href === resolved)) {
      return group.id;
    }
  }
  return null;
}

export function getAllowedHrefSet(access: SidebarAccessProfile | null): Set<string> | null {
  if (!access || isSuperAdminAccess(access)) return null;
  const { groups, standalone, settingsGroup } = filterAllNavigationByAccess(access);
  const allowed = new Set<string>();
  for (const group of groups) {
    for (const item of group.items) allowed.add(item.href);
  }
  for (const item of standalone) allowed.add(item.href);
  if (settingsGroup) {
    for (const item of settingsGroup.items) allowed.add(item.href);
  }
  return allowed;
}

export function canAccessDashboardPath(
  pathname: string,
  access: SidebarAccessProfile | null,
): boolean {
  if (!access) return false;
  if (isSuperAdminAccess(access)) return true;
  const resolved = resolveActiveNavHref(pathname);
  if (resolved === "/dashboard") return true;
  const allowed = getAllowedHrefSet(access);
  if (allowed !== null && !allowed.has(resolved)) return false;

  const actions = requiredActionsForPath(pathname);
  if (!actions) return true;

  const resource = findNavResourceForHref(resolved);
  if (!resource) return false;
  return actions.some((action) => hasResourceAction(resource, action, access));
}

const RESOURCE_ACTION_ALIAS_BASES: Record<string, readonly string[]> = {
  room_inventory: ["room_inventory", "rooms"],
  room_availability: ["room_availability", "room_blocks"],
  availability_sync: ["availability_sync", "ota_sync"],
  sync_monitor: ["sync_monitor", "ota_sync"],
  gst_config: ["gst_config", "invoice_settings"],
  invoices: ["invoices", "payments_gst_invoices"],
  payment_transactions: ["payment_transactions", "payments_gst_invoices"],
  edc_payments: ["edc_payments", "payments_gst_invoices"],
  cash_collections: ["cash_collections", "payments_gst_invoices"],
  outstanding_payments: ["outstanding_payments", "payments_gst_invoices", "payment_transactions"],
  room_assets_amenities: ["room_assets_amenities", "room_operations_audits"],
  room_inspections: ["room_inspections", "room_operations_audits"],
  asset_checklists: ["asset_checklists", "room_operations_audits"],
  amenity_checklists: ["amenity_checklists", "room_operations_audits"],
  room_readiness: ["room_readiness", "room_operations_audits"],
  misc_charges: ["misc_charges", "room_operations_audits"],
};

export function findNavResourceForHref(href: string): string | null {
  const resolved = resolveActiveNavHref(href);
  for (const item of standaloneNavigationItems) {
    if (item.href === resolved) return item.resource;
  }
  for (const group of navigationGroups) {
    for (const item of group.items) {
      if (item.href === resolved) return item.resource;
    }
  }
  for (const item of settingsNavigationGroup.items) {
    if (item.href === resolved) return item.resource;
  }
  return null;
}

export function hasResourceAction(
  resource: string,
  action: "view" | "create" | "update" | "delete",
  access: SidebarAccessProfile | null,
): boolean {
  if (!access) return false;
  if (isSuperAdminAccess(access)) return true;
  const permissionSet = new Set(access.permissions);
  const bases = RESOURCE_ACTION_ALIAS_BASES[resource] ?? [resource];
  return bases.some((base) =>
    permissionKeyAliases(`${base}.${action}`).some((key) => permissionSet.has(key)),
  );
}

const CREATE_ONLY_PATHS = new Set<string>([
  "/dashboard/add-room",
  "/dashboard/add-guest",
  "/dashboard/add-reservation",
  "/dashboard/add-service-assignment",
  "/dashboard/hotels-organisations/add",
  "/dashboard/room-categories/create",
  "/dashboard/dropdown-settings/create",
  "/dashboard/room-rate-mapping/create",
  "/dashboard/channel-connections/create",
  "/dashboard/room-pricing/create",
  "/dashboard/stay-extensions/create",
  "/dashboard/room-inspections/create",
  "/dashboard/employee-management/create",
  "/role-management/create",
  "/dashboard/users/create",
  "/dashboard/misc-charges/create",
  "/dashboard/room-assets-amenities/create",
  "/dashboard/room-assets-amenities/create-amenity",
  "/dashboard/room-assets-amenities/create-asset",
  "/dashboard/generate-invoice",
  "/dashboard/record-payment",
]);

const UPDATE_ONLY_PATHS = new Set<string>([
  "/dashboard/edit-room",
  "/dashboard/edit-guest",
  "/dashboard/edit-reservation",
  "/dashboard/edit-service-assignment",
  "/dashboard/edit-invoice",
  "/dashboard/misc-charges/edit",
  "/dashboard/room-categories/edit",
  "/dashboard/dropdown-settings/edit",
  "/dashboard/room-rate-mapping/edit",
  "/dashboard/channel-connections/edit",
  "/dashboard/room-availability/block",
  "/dashboard/room-pricing/edit",
  "/dashboard/stay-extensions/edit",
  "/dashboard/room-inspections/edit",
  "/dashboard/employee-management/edit",
  "/role-management/edit",
]);

const CREATE_OR_UPDATE_PATHS = new Set<string>([
  "/dashboard/add-edit-room",
  "/dashboard/add-edit-room-category",
  "/dashboard/add-edit-guest",
  "/dashboard/add-edit-reservation",
  "/dashboard/add-edit-service-assignment",
  "/dashboard/add-edit-user",
  "/dashboard/add-edit-rate-plan",
  "/dashboard/add-edit-miscellaneous-charge",
  "/dashboard/add-edit-stay-extension",
  "/dashboard/generate-edit-invoice",
  "/dashboard/record-edit-payment",
  "/dashboard/schedule-edit-inspection",
  "/dashboard/room-inspection-form",
]);

export function requiredActionsForPath(pathname: string): ("create" | "update")[] | null {
  const normalized = pathname.replace(/\/+$/, "") || "/dashboard";
  if (CREATE_ONLY_PATHS.has(normalized)) return ["create"];
  if (UPDATE_ONLY_PATHS.has(normalized)) return ["update"];
  if (CREATE_OR_UPDATE_PATHS.has(normalized)) return ["create", "update"];
  if (
    normalized.startsWith("/dashboard/edit-guest/") ||
    normalized.startsWith("/dashboard/hotels-organisations/edit/") ||
    normalized.startsWith("/dashboard/misc-charges/edit/") ||
    normalized.startsWith("/dashboard/room-assets-amenities/edit/") ||
    normalized.startsWith("/dashboard/room-assets-amenities/edit-amenity/") ||
    normalized.startsWith("/dashboard/room-assets-amenities/edit-asset/") ||
    (normalized.startsWith("/dashboard/users/") && normalized.endsWith("/edit"))
  ) {
    return ["update"];
  }
  return null;
}
