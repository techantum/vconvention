import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requirePageSession } from "@/lib/auth/session";
import { DEFAULT_BRANDING_THEME } from "@/lib/branding/theme";
import { getServerRouteState } from "@/lib/navigation/server-route-state";
import { getBrandingForTheme } from "@/server/services/branding-service";
import { listAuthorizedHotels } from "@/server/services/hotel-service";
import { listAuthorizedChannelConnections } from "@/server/services/ota-channel-service";
import { ChannelFormClient } from "./channel-form-client";

function initialsFor(name: string | null | undefined) {
  const parts = (name ?? "SA").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export async function ChannelFormServer({
  mode,
  searchParams,
}: {
  mode: "create" | "edit";
  searchParams: Promise<{ id?: string; hotelId?: string }>;
}) {
  const [rawParams, routeState, session] = await Promise.all([
    searchParams,
    getServerRouteState<{ id?: string; hotelId?: string }>("channel-connections"),
    requirePageSession(),
  ]);
  const params = {
    id: rawParams.id ?? routeState.id,
    hotelId: rawParams.hotelId ?? routeState.hotelId,
  };
  const [branding, hotels, overview] = await Promise.all([
    getBrandingForTheme().catch(() => DEFAULT_BRANDING_THEME),
    listAuthorizedHotels(session.user.id),
    mode === "edit"
      ? listAuthorizedChannelConnections(session.user.id).catch(() => ({
          connections: [],
          summary: {
            activeCount: 0,
            totalCount: 0,
            syncSuccessRate: 100,
            updatesToday: 0,
            lastGlobalSyncAt: null,
            alertsCount: 0,
            firstAlertMessage: null,
          },
        }))
      : Promise.resolve(null),
  ]);

  const initialConnection =
    mode === "edit" && params.id && overview
      ? overview.connections.find((c) => c.id === params.id) ?? null
      : null;

  const initialHotelId =
    initialConnection?.hotelId ??
    (params.hotelId && params.hotelId !== "all" ? params.hotelId : undefined) ??
    hotels[0]?.id ??
    "";

  return (
    <DashboardShell
      branding={branding}
      activeGroupId="channel-partners"
      activeHref="/dashboard/channel-connections"
      userInitials={initialsFor(session.user.name)}
    >
      <ChannelFormClient
        mode={mode}
        hotels={hotels.map((h) => ({ id: h.id, name: h.name, code: h.code }))}
        initialHotelId={initialHotelId}
        initialConnection={initialConnection}
      />
    </DashboardShell>
  );
}
