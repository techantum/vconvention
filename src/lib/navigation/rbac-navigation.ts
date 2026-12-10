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
