import { Suspense } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requirePageSession } from "@/lib/auth/session";
import { DEFAULT_BRANDING_THEME } from "@/lib/branding/theme";
import { getBrandingForTheme } from "@/server/services/branding-service";
import {
  loadActiveHotels,
  loadInitialInspections,
  resolveAllowedM04HotelIds,
} from "../room-inspections/inspection-data";
import { RoomReadinessClient } from "./room-readiness-client";

function initialsFor(name: string | null | undefined) {
  const parts = (name ?? "SA").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

async function RoomReadinessContent() {
  const session = await requirePageSession();
  const allowedHotelIds = await resolveAllowedM04HotelIds(session.user.id, [
    "room_readiness.view",
    "room_inspections.view",
    "room_operations_audits.view",
  ]);
  const [branding, initialInspections, initialHotels] = await Promise.all([
    getBrandingForTheme().catch(() => DEFAULT_BRANDING_THEME),
    loadInitialInspections(allowedHotelIds).catch(() => []),
    loadActiveHotels(allowedHotelIds).catch(() => []),
  ]);

  return (
    <DashboardShell
      branding={branding}
      activeGroupId="hotel-management"
      activeHref="/dashboard/room-readiness"
      userInitials={initialsFor(session.user.name)}
    >
      <RoomReadinessClient
        initialInspections={initialInspections}
        initialHotels={initialHotels}
      />
    </DashboardShell>
  );
}

export default function RoomReadinessPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-on-surface-muted">Loading room readiness...</p>}>
      <RoomReadinessContent />
    </Suspense>
  );
}
