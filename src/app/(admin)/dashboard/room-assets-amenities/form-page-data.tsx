import { asc, eq } from "drizzle-orm";
import { Suspense } from "react";
import { z } from "zod";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requirePageSession } from "@/lib/auth/session";
import { DEFAULT_BRANDING_THEME } from "@/lib/branding/theme";
import { db } from "@/lib/db/client";
import { dropdownGroups, dropdownOptions, roomAssetsAmenities } from "@/lib/db/domain-schema";
import { getBrandingForTheme } from "@/server/services/branding-service";
import { listAuthorizedRoomCategories } from "@/server/services/room-category-service";
import { AssetAmenityFormClient, type AssetAmenityFormMode } from "./asset-amenity-form-client";
import type {
  DropdownItemTypeOption,
  RoomAssetAmenityRecord,
} from "./room-assets-amenities-client";

function initialsFor(name: string | null | undefined) {
  const parts = (name ?? "SA").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

async function loadActiveDropdownOptions(): Promise<DropdownItemTypeOption[]> {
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

  return rows
    .filter((row) => row.isActive)
    .map((row) => ({
      id: row.id,
      label: row.label,
      value: row.value,
      itemType: row.itemType ?? "",
      status: "Active" as const,
      sortOrder: row.sortOrder,
    }));
}

async function CreateAssetAmenityContent({ mode }: { mode?: AssetAmenityFormMode }) {
  const session = await requirePageSession();
  const [branding, dropdownOptionsList, activeCategories] = await Promise.all([
    getBrandingForTheme().catch(() => DEFAULT_BRANDING_THEME),
    loadActiveDropdownOptions().catch(() => []),
    listAuthorizedRoomCategories(session.user.id, { status: "active" }).catch(() => []),
  ]);

  const roomCategoryNames = Array.from(
    new Set(activeCategories.map((cat) => cat.name.trim()).filter(Boolean)),
  );

  return (
    <DashboardShell
      branding={branding}
      activeGroupId="hotel-management"
      activeHref="/dashboard/room-assets-amenities"
      userInitials={initialsFor(session.user.name)}
    >
      <AssetAmenityFormClient
        initialItem={null}
        initialDropdownOptions={dropdownOptionsList}
        initialRoomCategories={roomCategoryNames}
        mode={mode}
      />
    </DashboardShell>
  );
}

async function EditAssetAmenityContent({
  params,
  mode,
}: {
  params: Promise<{ itemId: string }>;
  mode?: AssetAmenityFormMode;
}) {
  const session = await requirePageSession();
  const [branding, resolvedParams, dropdownOptionsList, activeCategories] = await Promise.all([
    getBrandingForTheme().catch(() => DEFAULT_BRANDING_THEME),
    params,
    loadActiveDropdownOptions().catch(() => []),
    listAuthorizedRoomCategories(session.user.id, { status: "active" }).catch(() => []),
  ]);

  const roomCategoryNames = Array.from(
    new Set(activeCategories.map((cat) => cat.name.trim()).filter(Boolean)),
  );

  let initialItem: RoomAssetAmenityRecord | null = null;
  let loadError: string | null = null;

  const parsedId = z.uuid().safeParse(resolvedParams.itemId);
  if (!parsedId.success) {
    loadError = "Invalid item identifier.";
  } else {
    const [row] = await db
      .select()
      .from(roomAssetsAmenities)
      .where(eq(roomAssetsAmenities.id, parsedId.data))
      .limit(1);

    if (row) {
      initialItem = {
        id: row.id,
        itemTypeId: row.itemTypeId,
        itemTypeLabel: row.itemTypeLabel,
        kind: row.kind,
        name: row.name,
        skuPrefix: row.skuPrefix,
        replacementCost: row.replacementCost,
        roomCategories: Array.isArray(row.roomCategories) ? row.roomCategories : [],
        isActive: row.isActive,
      };
    } else {
      loadError = "Item not found.";
    }
  }

  return (
    <DashboardShell
      branding={branding}
      activeGroupId="hotel-management"
      activeHref="/dashboard/room-assets-amenities"
      userInitials={initialsFor(session.user.name)}
    >
      <AssetAmenityFormClient
        initialItem={initialItem}
        initialDropdownOptions={dropdownOptionsList}
        initialRoomCategories={roomCategoryNames}
        loadError={loadError}
        mode={mode}
      />
    </DashboardShell>
  );
}

export function renderCreateAssetAmenityPage(mode?: AssetAmenityFormMode) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-on-surface-muted">Loading form...</p>}>
      <CreateAssetAmenityContent mode={mode} />
    </Suspense>
  );
}

export function renderEditAssetAmenityPage(
  params: Promise<{ itemId: string }>,
  mode?: AssetAmenityFormMode,
) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-on-surface-muted">Loading item...</p>}>
      <EditAssetAmenityContent params={params} mode={mode} />
    </Suspense>
  );
}
