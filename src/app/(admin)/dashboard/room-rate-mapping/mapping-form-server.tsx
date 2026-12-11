import { and, eq } from "drizzle-orm";
import { requirePageSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { roomRatePlans } from "@/lib/db/domain-schema";
import { getServerRouteState } from "@/lib/navigation/server-route-state";
import { listAuthorizedHotels } from "@/server/services/hotel-service";
import {
  listAuthorizedChannelConnections,
  listAuthorizedRoomRateMappings,
} from "@/server/services/ota-channel-service";
import { listAuthorizedRoomCategories } from "@/server/services/room-category-service";
import { MappingFormClient } from "./mapping-form-client";

export async function MappingFormServer({
  mode,
  searchParams,
}: {
  mode: "create" | "edit";
  searchParams: Promise<{
    id?: string;
    hotelId?: string;
    channelConnectionId?: string;
    categoryId?: string;
    extRoomId?: string;
    extRoomName?: string;
    extRateId?: string;
    extRateName?: string;
  }>;
}) {
  const [rawParams, routeState, session] = await Promise.all([
    searchParams,
    getServerRouteState<{
      id?: string;
      hotelId?: string;
      channelConnectionId?: string;
      categoryId?: string;
      extRoomId?: string;
      extRoomName?: string;
      extRateId?: string;
      extRateName?: string;
    }>("room-rate-mapping"),
    requirePageSession(),
  ]);
  const params = {
    id: rawParams.id ?? routeState.id,
    hotelId: rawParams.hotelId ?? routeState.hotelId,
    channelConnectionId: rawParams.channelConnectionId ?? routeState.channelConnectionId,
    categoryId: rawParams.categoryId ?? routeState.categoryId,
    extRoomId: rawParams.extRoomId ?? routeState.extRoomId,
    extRoomName: rawParams.extRoomName ?? routeState.extRoomName,
    extRateId: rawParams.extRateId ?? routeState.extRateId,
    extRateName: rawParams.extRateName ?? routeState.extRateName,
  };
  const [hotels, allOverview] = await Promise.all([
    listAuthorizedHotels(session.user.id),
    listAuthorizedChannelConnections(session.user.id).catch(() => ({
      connections: [],
    })),
  ]);

  let hotelId =
    (params.hotelId && hotels.some((h) => h.id === params.hotelId) ? params.hotelId : undefined) ??
    allOverview.connections[0]?.hotelId ??
    hotels[0]?.id ??
    "";

  if (mode === "edit" && params.id) {
    // Find mapping across accessible hotels if hotelId wasn't passed
    const candidateHotels = params.hotelId ? [params.hotelId] : hotels.map((h) => h.id);
    for (const hId of candidateHotels) {
      const list = await listAuthorizedRoomRateMappings(session.user.id, hId).catch(() => []);
      const found = list.find((m) => m.id === params.id);
      if (found) {
        hotelId = found.hotelId;
        break;
      }
    }
  }

  const hotelName = hotels.find((h) => h.id === hotelId)?.name ?? "";
  const connections = allOverview.connections
    .filter((c) => c.hotelId === hotelId)
    .map((c) => ({ id: c.id, channelName: c.channelName }));

  const [mappings, categories, ratePlanRows] = hotelId
    ? await Promise.all([
        listAuthorizedRoomRateMappings(session.user.id, hotelId).catch(() => []),
        listAuthorizedRoomCategories(session.user.id, { hotelId }).catch(() => []),
        db
          .select({
            id: roomRatePlans.id,
            roomCategoryId: roomRatePlans.roomCategoryId,
            name: roomRatePlans.planName,
            weekdayRate: roomRatePlans.weekdayRate,
            weekendRate: roomRatePlans.weekendRate,
          })
          .from(roomRatePlans)
          .where(and(eq(roomRatePlans.hotelId, hotelId), eq(roomRatePlans.status, "active"))),
      ])
    : [[], [], []];

  const initialRowRaw =
    mode === "edit" && params.id ? mappings.find((m) => m.id === params.id) ?? null : null;

  return (
    <MappingFormClient
      mode={mode}
      hotelId={hotelId}
      hotelName={hotelName}
      connections={connections}
      categories={categories.map((c) => ({
        id: c.id,
        name: c.name,
        code: c.code,
        baseRate: Number(c.baseRate),
      }))}
      ratePlans={ratePlanRows.map((rp) => ({
        id: rp.id,
        roomCategoryId: rp.roomCategoryId,
        name: rp.name,
        weekdayRate: Number(rp.weekdayRate),
        weekendRate: Number(rp.weekendRate),
      }))}
      initialConnectionId={params.channelConnectionId ?? connections[0]?.id ?? ""}
      initialRow={
        initialRowRaw
          ? {
              id: initialRowRaw.id,
              hotelId: initialRowRaw.hotelId,
              channelConnectionId: initialRowRaw.channelConnectionId,
              roomCategoryId: initialRowRaw.roomCategoryId,
              roomCategoryName: initialRowRaw.roomCategoryName,
              ratePlanId: initialRowRaw.ratePlanId,
              externalRoomTypeId: initialRowRaw.externalRoomTypeId,
              externalRoomTypeName: initialRowRaw.externalRoomTypeName,
              externalRatePlanId: initialRowRaw.externalRatePlanId,
              externalRatePlanName: initialRowRaw.externalRatePlanName,
              markupPercent: Number(initialRowRaw.markupPercent),
            }
          : null
      }
      prefillCategoryId={params.categoryId}
      prefillExtRoomId={params.extRoomId}
      prefillExtRoomName={params.extRoomName}
      prefillExtRateId={params.extRateId}
      prefillExtRateName={params.extRateName}
    />
  );
}
