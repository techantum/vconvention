import { Suspense } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DEFAULT_BRANDING_THEME } from "@/lib/branding/theme";
import { requirePageSession } from "@/lib/auth/session";
import { hotelIdParamSchema } from "@/lib/validations/hotels";
import type { HotelRecord } from "@/server/repositories/hotel-repository";
import { getBrandingForTheme } from "@/server/services/branding-service";
import { getAuthorizedHotel } from "@/server/services/hotel-service";
import { PropertyFormClient } from "./property-form-client";

function initialsFor(name: string | null | undefined) {
  const parts = (name ?? "SA").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

async function AddEditPropertyContent({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const session = await requirePageSession();
  const [branding, resolvedParams] = await Promise.all([
    getBrandingForTheme().catch(() => DEFAULT_BRANDING_THEME),
    searchParams,
  ]);

  let initialHotel: HotelRecord | null = null;
  let loadError: string | null = null;

  if (resolvedParams.id) {
    const parsedId = hotelIdParamSchema.safeParse(resolvedParams.id);
    if (!parsedId.success) {
      loadError = "Invalid property identifier.";
    } else {
      try {
        initialHotel = await getAuthorizedHotel(session.user.id, parsedId.data);
      } catch (error) {
        loadError = error instanceof Error ? error.message : "Failed to load property.";
      }
    }
  }

  return (
    <DashboardShell
      branding={branding}
      activeGroupId="hotel-management"
      activeHref="/dashboard/hotels-organisations"
      userInitials={initialsFor(session.user.name)}
    >
      <PropertyFormClient initialHotel={initialHotel} loadError={loadError} />
    </DashboardShell>
  );
}

export default function AddEditPropertyPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-on-surface-muted">Loading property form...</p>}>
      <AddEditPropertyContent searchParams={searchParams} />
    </Suspense>
  );
}
