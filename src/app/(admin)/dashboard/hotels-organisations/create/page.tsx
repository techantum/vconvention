import { Suspense } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requirePageSession } from "@/lib/auth/session";
import { DEFAULT_BRANDING_THEME } from "@/lib/branding/theme";
import { getBrandingForTheme } from "@/server/services/branding-service";
import { getNextPropertyCode } from "@/server/services/hotel-service";
import { PropertyFormClient } from "../property-form-client";

function initialsFor(name: string | null | undefined) {
  const parts = (name ?? "SA").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

async function CreatePropertyContent() {
  const session = await requirePageSession();
  const [branding, suggestedCode] = await Promise.all([
    getBrandingForTheme().catch(() => DEFAULT_BRANDING_THEME),
    getNextPropertyCode(),
  ]);

  return (
    <DashboardShell
      branding={branding}
      activeGroupId="hotel-management"
      activeHref="/dashboard/hotels-organisations"
      userInitials={initialsFor(session.user.name)}
    >
      <PropertyFormClient initialHotel={null} suggestedCode={suggestedCode} />
    </DashboardShell>
  );
}

export default function CreatePropertyPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-on-surface-muted">Loading property form...</p>}>
      <CreatePropertyContent />
    </Suspense>
  );
}
