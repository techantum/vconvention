import { asc, eq } from "drizzle-orm";
import { Suspense } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requirePageSession } from "@/lib/auth/session";
import { DEFAULT_BRANDING_THEME } from "@/lib/branding/theme";
import { db } from "@/lib/db/client";
import { dropdownGroups, dropdownOptions } from "@/lib/db/domain-schema";
import { getBrandingForTheme } from "@/server/services/branding-service";
import {
  RoomAssetsAmenitiesClient,
  type AssetAmenityOption,
} from "./room-assets-amenities-client";

function initialsFor(name: string | null | undefined) {
  const parts = (name ?? "SA").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

async function loadInitialOptions(): Promise<AssetAmenityOption[]> {
  const [group] = await db
    .select({ id: dropdownGroups.id })
    .from(dropdownGroups)
    .where(eq(dropdownGroups.key, "item_type"))
    .limit(1);

  if (!group) return [];

  const rows = await db
    .select()
    .from(dropdownOptions)
    .where(eq(dropdownOptions.groupId, group.id))
    .orderBy(asc(dropdownOptions.sortOrder), asc(dropdownOptions.label));

  return rows.map((row) => ({
    id: row.id,
    label: row.label,
    value: row.value,
    itemType: row.itemType ?? "",
    status: row.isActive ? "Active" : "Inactive",
    sortOrder: row.sortOrder,
  }));
}

async function RoomAssetsAmenitiesContent() {
  const session = await requirePageSession();
  const [branding, initialOptions] = await Promise.all([
    getBrandingForTheme().catch(() => DEFAULT_BRANDING_THEME),
    loadInitialOptions().catch(() => []),
  ]);

  return (
    <DashboardShell
      branding={branding}
      activeGroupId="hotel-management"
      activeHref="/dashboard/room-assets-amenities"
      userInitials={initialsFor(session.user.name)}
    >
      <RoomAssetsAmenitiesClient initialOptions={initialOptions} />
    </DashboardShell>
  );
}

export default function RoomAssetsAmenitiesPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-on-surface-muted">Loading assets and amenities...</p>}>
      <RoomAssetsAmenitiesContent />
    </Suspense>
  );
}
