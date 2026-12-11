import { and, asc, eq, inArray } from "drizzle-orm";
import { Suspense } from "react";
import { z } from "zod";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requirePageSession } from "@/lib/auth/session";
import { DEFAULT_BRANDING_THEME } from "@/lib/branding/theme";
import { db } from "@/lib/db/client";
import { hotels, dropdownGroups, dropdownOptions, roomAssetsAmenities } from "@/lib/db/domain-schema";
import { getBrandingForTheme } from "@/server/services/branding-service";
import { listAuthorizedRoomCategories } from "@/server/services/room-category-service";
import { resolveAllowedM04HotelIds } from "../room-inspections/inspection-data";
import { AssetAmenityFormClient, type AssetAmenityFormMode } from "./asset-amenity-form-client";
import type {
  DropdownItemTypeOption,
  HotelFilterOption,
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

async function loadActiveHotels(
  allowedHotelIds: "all" | string[],
): Promise<HotelFilterOption[]> {
  if (allowedHotelIds !== "all" && allowedHotelIds.length === 0) {
    return [];
  }

  return db
    .select({ id: hotels.id, code: hotels.code, name: hotels.name })
    .from(hotels)
    .where(
      allowedHotelIds !== "all"
        ? and(eq(hotels.status, "active"), inArray(hotels.id, allowedHotelIds))
        : eq(hotels.status, "active"),
    )
    .orderBy(asc(hotels.name));
}

async function CreateAssetAmenityContent({ mode }: { mode?: AssetAmenityFormMode }) {
  const session = await requirePageSession();
  const allowedHotelIds = await resolveAllowedM04HotelIds(session.user.id, [
    "room_assets_amenities.create",
    "room_operations_audits.create",
  ]);
  const [branding, dropdownOptionsList, activeHotels, activeCategories] = await Promise.all([
    getBrandingForTheme().catch(() => DEFAULT_BRANDING_THEME),
    loadActiveDropdownOptions().catch(() => []),
    loadActiveHotels(allowedHotelIds).catch(() => []),
    listAuthorizedRoomCategories(session.user.id, { status: "active" }).catch(() => []),
  ]);

  const defaultHotelId = activeHotels[0]?.id;
  const scopedCategories = defaultHotelId
    ? activeCategories.filter((cat) => cat.hotelId === defaultHotelId)
    : activeCategories;
  const roomCategoryNames = Array.from(
    new Set(scopedCategories.map((cat) => cat.name.trim()).filter(Boolean)),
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
        initialHotels={activeHotels}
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
  const allowedHotelIds = await resolveAllowedM04HotelIds(session.user.id, [
    "room_assets_amenities.update",
    "room_operations_audits.update",
  ]);
  const [branding, resolvedParams, dropdownOptionsList, activeHotels, activeCategories] =
    await Promise.all([
      getBrandingForTheme().catch(() => DEFAULT_BRANDING_THEME),
      params,
      loadActiveDropdownOptions().catch(() => []),
      loadActiveHotels(allowedHotelIds).catch(() => []),
      listAuthorizedRoomCategories(session.user.id, { status: "active" }).catch(() => []),
    ]);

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
      const canAccessItem =
        allowedHotelIds === "all" ||
        !row.hotelId ||
        allowedHotelIds.includes(row.hotelId);
      if (!canAccessItem) {
        loadError = "You do not have permission to edit this item.";
      } else {
        initialItem = {
          id: row.id,
          hotelId: row.hotelId ?? null,
          itemTypeId: row.itemTypeId,
          itemTypeLabel: row.itemTypeLabel,
          kind: row.kind,
          name: row.name,
          description: row.description ?? null,
          skuPrefix: row.skuPrefix,
          expectedQuantity: row.expectedQuantity ?? 1,
          replacementCost: row.replacementCost,
          roomCategories: Array.isArray(row.roomCategories) ? row.roomCategories : [],
          isMandatory: row.isMandatory,
          isActive: row.isActive,
        };
      }
    } else {
      loadError = "Item not found.";
    }
  }

  const targetHotelId = initialItem?.hotelId ?? activeHotels[0]?.id;
  const scopedCategories = targetHotelId
    ? activeCategories.filter((cat) => cat.hotelId === targetHotelId)
    : activeCategories;
  const roomCategoryNames = Array.from(
    new Set(scopedCategories.map((cat) => cat.name.trim()).filter(Boolean)),
  );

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
        initialHotels={activeHotels}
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
