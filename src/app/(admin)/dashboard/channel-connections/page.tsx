import { Suspense } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requirePageSession } from "@/lib/auth/session";
import { DEFAULT_BRANDING_THEME } from "@/lib/branding/theme";
import { pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";
import { getBrandingForTheme } from "@/server/services/branding-service";
import { listAuthorizedHotels } from "@/server/services/hotel-service";
import { listAuthorizedChannelConnections } from "@/server/services/ota-channel-service";
import { ChannelConnectionsClient } from "./channel-connections-client";

function initialsFor(name: string | null | undefined) {
  const parts = (name ?? "SA").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

async function ChannelConnectionsContent() {
  const session = await requirePageSession();
  const [branding, hotels] = await Promise.all([
    getBrandingForTheme().catch(() => DEFAULT_BRANDING_THEME),
    listAuthorizedHotels(session.user.id),
  ]);

  const defaultHotelId = pickDefaultVConventionHotelId(hotels) || (hotels[0]?.id ?? "");
  const initialOverview =
    hotels.length > 0
      ? await listAuthorizedChannelConnections(
          session.user.id,
          defaultHotelId === "all" ? undefined : defaultHotelId,
        ).catch(() => ({
          connections: [],
          summary: {
            activeCount: 0,
            totalCount: 0,
            syncSuccessRate: 100,
            updatesToday: 0,
            lastGlobalSyncAt: null,
            alertsCount: 0,
            firstAlertMessage: "Could not load OTA channels",
          },
        }))
      : {
          connections: [],
          summary: {
            activeCount: 0,
            totalCount: 0,
            syncSuccessRate: 100,
            updatesToday: 0,
            lastGlobalSyncAt: null,
            alertsCount: 0,
            firstAlertMessage: "No hotel assigned",
          },
        };

  return (
    <DashboardShell
      branding={branding}
      activeGroupId="channel-partners"
      activeHref="/dashboard/channel-connections"
      userInitials={initialsFor(session.user.name)}
    >
      <ChannelConnectionsClient
        hotels={hotels.map((h) => ({ id: h.id, name: h.name, code: h.code }))}
        initialHotelId={defaultHotelId}
        initialOverview={initialOverview}
      />
    </DashboardShell>
  );
}

export default function ChannelConnectionsPage() {
  return (
    <Suspense
      fallback={
        <p className="p-6 text-sm text-on-surface-muted">Loading channel connections...</p>
      }
    >
      <ChannelConnectionsContent />
    </Suspense>
  );
}
