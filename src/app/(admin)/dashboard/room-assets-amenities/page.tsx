import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import { Suspense } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requirePageSession } from "@/lib/auth/session";
import { DEFAULT_BRANDING_THEME } from "@/lib/branding/theme";
import { db } from "@/lib/db/client";
import { hotels, roomAssetsAmenities } from "@/lib/db/domain-schema";
import { getBrandingForTheme } from "@/server/services/branding-service";
import { resolveAllowedM04HotelIds } from "../room-inspections/inspection-data";
import {
  RoomAssetsAmenitiesClient,
  type HotelFilterOption,
  type RoomAssetAmenityRecord,
} from "./room-assets-amenities-client";

function initialsFor(name: string | null | undefined) {
  const parts = (name ?? "SA").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

async function loadInitialItems(
  allowedHotelIds: "all" | string[],
): Promise<RoomAssetAmenityRecord[]> {
  if (allowedHotelIds !== "all" && allowedHotelIds.length === 0) {
    return [];
  }

  const rows =
    allowedHotelIds === "all"
      ? await db.select().from(roomAssetsAmenities).orderBy(asc(roomAssetsAmenities.name))
      : await db
          .select()
          .from(roomAssetsAmenities)
          .where(
            or(
              isNull(roomAssetsAmenities.hotelId),
              inArray(roomAssetsAmenities.hotelId, allowedHotelIds),
            ),
          )
          .orderBy(asc(roomAssetsAmenities.name));

  return rows.map((row) => ({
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
  }));
}

async function loadActiveHotels(
  allowedHotelIds: "all" | string[],
): Promise<HotelFilterOption[]> {
  if (allowedHotelIds !== "all" && allowedHotelIds.length === 0) {
    return [];
  }

  const rows = await db
    .select({ id: hotels.id, code: hotels.code, name: hotels.name })
    .from(hotels)
    .where(
      allowedHotelIds !== "all"
        ? and(eq(hotels.status, "active"), inArray(hotels.id, allowedHotelIds))
        : eq(hotels.status, "active"),
    )
    .orderBy(asc(hotels.name));

  return rows;
}

async function RoomAssetsAmenitiesContent() {
  const session = await requirePageSession();
  const allowedHotelIds = await resolveAllowedM04HotelIds(session.user.id, [
    "room_assets_amenities.view",
    "room_operations_audits.view",
  ]);
  const [branding, initialItems, initialHotels] = await Promise.all([
    getBrandingForTheme().catch(() => DEFAULT_BRANDING_THEME),
    loadInitialItems(allowedHotelIds).catch(() => []),
    loadActiveHotels(allowedHotelIds).catch(() => []),
  ]);

  return (
    <DashboardShell
      branding={branding}
      activeGroupId="hotel-management"
      activeHref="/dashboard/room-assets-amenities"
      userInitials={initialsFor(session.user.name)}
    >
      <RoomAssetsAmenitiesClient initialItems={initialItems} initialHotels={initialHotels} />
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
