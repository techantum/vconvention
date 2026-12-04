import { asc, eq } from "drizzle-orm";
import { Suspense } from "react";
import { z } from "zod";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requirePageSession } from "@/lib/auth/session";
import { DEFAULT_BRANDING_THEME } from "@/lib/branding/theme";
import { db } from "@/lib/db/client";
import { dropdownGroups, dropdownOptions } from "@/lib/db/domain-schema";
import { getBrandingForTheme } from "@/server/services/branding-service";
import { AssetAmenityFormClient } from "../../asset-amenity-form-client";
import type { AssetAmenityOption } from "../../room-assets-amenities-client";

function initialsFor(name: string | null | undefined) {
  const parts = (name ?? "SA").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

async function EditAssetAmenityContent({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  const session = await requirePageSession();
  const [branding, resolvedParams] = await Promise.all([
    getBrandingForTheme().catch(() => DEFAULT_BRANDING_THEME),
    params,
  ]);

  let initialItem: AssetAmenityOption | null = null;
  let dropdownOptionsList: AssetAmenityOption[] = [];
  let loadError: string | null = null;

  const parsedId = z.uuid().safeParse(resolvedParams.itemId);
  if (!parsedId.success) {
    loadError = "Invalid item identifier.";
  } else {
    const [group] = await db
      .select({ id: dropdownGroups.id })
      .from(dropdownGroups)
      .where(eq(dropdownGroups.key, "item_type"))
      .limit(1);

    if (group) {
      const rows = await db
        .select()
        .from(dropdownOptions)
        .where(eq(dropdownOptions.groupId, group.id))
        .orderBy(asc(dropdownOptions.sortOrder), asc(dropdownOptions.label));

      dropdownOptionsList = rows
        .filter((row) => row.isActive)
        .map((row) => ({
          id: row.id,
          label: row.label,
          value: row.value,
          itemType: row.itemType ?? "",
          status: "Active" as const,
          sortOrder: row.sortOrder,
        }));

      const match = rows.find((row) => row.id === parsedId.data);
      if (match) {
        initialItem = {
          id: match.id,
          label: match.label,
          value: match.value,
          itemType: match.itemType ?? "",
          status: match.isActive ? "Active" : "Inactive",
          sortOrder: match.sortOrder,
        };
      } else {
        loadError = "Item not found.";
      }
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
        dropdownOptions={dropdownOptionsList}
        loadError={loadError}
      />
    </DashboardShell>
  );
}

export default function EditAssetAmenityPage({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-on-surface-muted">Loading item...</p>}>
      <EditAssetAmenityContent params={params} />
    </Suspense>
  );
}
