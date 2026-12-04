import { Suspense } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DEFAULT_BRANDING_THEME } from "@/lib/branding/theme";
import { requirePageSession } from "@/lib/auth/session";
import { getBrandingForTheme } from "@/server/services/branding-service";
import { listAuthorizedHotels } from "@/server/services/hotel-service";
import { PropertiesClient } from "./properties-client";

function initialsFor(name: string | null | undefined) {
  const parts = (name ?? "SA").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

async function HotelsOrganisationsContent() {
  const session = await requirePageSession();
  const [branding, hotels] = await Promise.all([
    getBrandingForTheme().catch(() => DEFAULT_BRANDING_THEME),
    listAuthorizedHotels(session.user.id),
  ]);

  return (
    <DashboardShell
      branding={branding}
      activeGroupId="hotel-management"
      activeHref="/dashboard/hotels-organisations"
      userInitials={initialsFor(session.user.name)}
    >
      <PropertiesClient initialHotels={hotels} />
    </DashboardShell>
  );
}

export default function HotelsOrganisationsPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-on-surface-muted">Loading properties...</p>}>
      <HotelsOrganisationsContent />
    </Suspense>
  );
}
