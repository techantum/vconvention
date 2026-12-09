import { getServerEnv } from "@/config/env";
import type {
  AvailabilityUpdateItem,
  OtaBookingRevisionPayload,
  OtaConnectionTestResult,
  OtaExternalListing,
  OtaProviderAdapter,
  OtaPushResult,
  RateRestrictionUpdateItem,
} from "@/lib/ota/types";

function resolveApiConfig(overrideKey?: string | null) {
  const env = getServerEnv();
  const apiKey = overrideKey?.trim() || env.CHANNEX_API_KEY?.trim() || null;
  const baseUrl = env.CHANNEX_API_BASE_URL.replace(/\/+$/, "");
  return { apiKey, baseUrl };
}

async function channexFetch(
  path: string,
  apiKey: string,
  init?: RequestInit,
): Promise<{ ok: boolean; status: number; data: unknown }> {
  const { baseUrl } = resolveApiConfig(apiKey);
  const url = `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
  const response = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "user-api-key": apiKey,
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(15_000),
  });

  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  return { ok: response.ok, status: response.status, data };
}

function chunkArray<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function extractChannexErrorDetail(data: unknown): string {
  if (!data) return "";
  try {
    const raw = typeof data === "string" ? data : JSON.stringify(data);
    return raw.length > 240 ? `${raw.slice(0, 240)}...` : raw;
  } catch {
    return "";
  }
}

function parseBookingRevisionData(
  revisionId: string,
  raw: Record<string, unknown>,
): OtaBookingRevisionPayload {
  const attrs =
    typeof raw.attributes === "object" && raw.attributes !== null
      ? (raw.attributes as Record<string, unknown>)
      : raw;

  const customer =
    typeof attrs.customer === "object" && attrs.customer !== null
      ? (attrs.customer as Record<string, unknown>)
      : {};

  const rooms = Array.isArray(attrs.rooms) ? (attrs.rooms as Record<string, unknown>[]) : [];
  const firstRoom = rooms[0] ?? {};
  const occupancy =
    typeof firstRoom.occupancy === "object" && firstRoom.occupancy !== null
      ? (firstRoom.occupancy as Record<string, unknown>)
      : {};

  const rawStatus = String(attrs.status ?? "new").toLowerCase();
  const status: "new" | "modified" | "cancelled" =
    rawStatus === "cancelled" || rawStatus === "canceled"
      ? "cancelled"
      : rawStatus === "modified"
        ? "modified"
        : "new";

  const firstName = String(customer.name ?? "").trim();
  const lastName = String(customer.surname ?? "").trim();
  const guestName =
    [firstName, lastName].filter(Boolean).join(" ") ||
    String(attrs.guest_name ?? "OTA Guest").trim();

  const paymentCollect = String(attrs.payment_collect ?? "ota").toLowerCase();
  const paymentCollectionType =
    paymentCollect === "property" || paymentCollect === "hotel" ? "pay_at_hotel" : "ota_prepaid";

  const summedRoomAmounts = rooms.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const grossAmount = Number(attrs.amount ?? 0) || summedRoomAmounts || 0;

  return {
    revisionId: String(attrs.revision_id ?? revisionId),
    bookingId: String(attrs.ota_reservation_code ?? attrs.unique_id ?? attrs.booking_id ?? revisionId),
    propertyId: String(attrs.property_id ?? ""),
    channelName: String(attrs.ota_name ?? attrs.channel_name ?? "Channex OTA"),
    status,
    guestName,
    guestEmail: customer.mail ? String(customer.mail) : null,
    guestPhone: customer.phone ? String(customer.phone) : null,
    externalRoomTypeId: firstRoom.room_type_id ? String(firstRoom.room_type_id) : null,
    checkInDate: String(attrs.arrival_date ?? firstRoom.checkin_date ?? ""),
    checkOutDate: String(attrs.departure_date ?? firstRoom.checkout_date ?? ""),
    adults: Number(occupancy.adults ?? 1) || 1,
    children: Number(occupancy.children ?? 0) || 0,
    currency: String(attrs.currency ?? "INR"),
    grossAmount,
    paymentCollectionType,
    raw,
  };
}

export class ChannexAdapter implements OtaProviderAdapter {
  readonly providerName = "channex";

  async testConnection(input: {
    propertyId: string;
    apiKey?: string | null;
  }): Promise<OtaConnectionTestResult> {
    const { apiKey } = resolveApiConfig(input.apiKey);
    if (!apiKey) {
      return {
        ok: true,
        mode: "simulated",
        message:
          "Running in local Channex simulation mode (set CHANNEX_API_KEY in .env for live API calls).",
        propertyTitle: `Simulated Property (${input.propertyId})`,
      };
    }

    try {
      const res = await channexFetch(`/properties/${encodeURIComponent(input.propertyId)}`, apiKey);
      if (!res.ok) {
        return {
          ok: false,
          mode: "live",
          message: `Channex responded with HTTP ${res.status}. Verify Property ID and API key.`,
        };
      }
      const record = res.data as { data?: { attributes?: { title?: string } } } | null;
      return {
        ok: true,
        mode: "live",
        message: "Connected to Channex live API.",
        propertyTitle: record?.data?.attributes?.title,
      };
    } catch (error) {
      return {
        ok: false,
        mode: "live",
        message: error instanceof Error ? error.message : "Failed to reach Channex API.",
      };
    }
  }

  async pushAvailability(input: {
    updates: AvailabilityUpdateItem[];
    apiKey?: string | null;
  }): Promise<OtaPushResult> {
    if (input.updates.length === 0) {
      return {
        ok: true,
        mode: "simulated",
        httpStatus: 200,
        message: "No mapped availability updates to push.",
        pushedCount: 0,
      };
    }

    const { apiKey } = resolveApiConfig(input.apiKey);
    if (!apiKey) {
      return {
        ok: true,
        mode: "simulated",
        httpStatus: 200,
        message: `Simulated Channex availability push (${input.updates.length} date segments).`,
        pushedCount: input.updates.length,
      };
    }

    const batches = chunkArray(input.updates, 300);
    let pushedTotal = 0;
    let lastStatus = 200;
    let lastData: unknown = null;

    try {
      for (const batch of batches) {
        const body = {
          values: batch.map((u) => ({
            property_id: u.propertyId,
            room_type_id: u.roomTypeId,
            date_from: u.dateFrom,
            date_to: u.dateTo,
            availability: Math.max(0, Math.floor(u.availability)),
          })),
        };
        const res = await channexFetch("/availability", apiKey, {
          method: "POST",
          body: JSON.stringify(body),
        });
        lastStatus = res.status;
        lastData = res.data;
        if (!res.ok) {
          const detail = extractChannexErrorDetail(res.data);
          return {
            ok: false,
            mode: "live",
            httpStatus: res.status,
            message: `Channex availability push failed (HTTP ${res.status})${detail ? `: ${detail}` : "."}`,
            pushedCount: pushedTotal,
            rawResponse: res.data,
          };
        }
        pushedTotal += batch.length;
      }
      return {
        ok: true,
        mode: "live",
        httpStatus: lastStatus,
        message: `Pushed ${pushedTotal} availability updates to Channex.`,
        pushedCount: pushedTotal,
        rawResponse: lastData,
      };
    } catch (error) {
      return {
        ok: false,
        mode: "live",
        httpStatus: 502,
        message: error instanceof Error ? error.message : "Channex network error.",
        pushedCount: pushedTotal,
      };
    }
  }

  async pushRates(input: {
    updates: RateRestrictionUpdateItem[];
    apiKey?: string | null;
  }): Promise<OtaPushResult> {
    if (input.updates.length === 0) {
      return {
        ok: true,
        mode: "simulated",
        httpStatus: 200,
        message: "No mapped rate updates to push.",
        pushedCount: 0,
      };
    }

    const { apiKey } = resolveApiConfig(input.apiKey);
    if (!apiKey) {
      return {
        ok: true,
        mode: "simulated",
        httpStatus: 200,
        message: `Simulated Channex rate push (${input.updates.length} rate segments).`,
        pushedCount: input.updates.length,
      };
    }

    const batches = chunkArray(input.updates, 300);
    let pushedTotal = 0;
    let lastStatus = 200;
    let lastData: unknown = null;

    try {
      for (const batch of batches) {
        const body = {
          values: batch.map((u) => ({
            property_id: u.propertyId,
            rate_plan_id: u.ratePlanId,
            date_from: u.dateFrom,
            date_to: u.dateTo,
            ...(u.rate !== undefined ? { rate: u.rate } : {}),
            ...(u.stopSell !== undefined ? { stop_sell: u.stopSell } : {}),
          })),
        };
        const res = await channexFetch("/restrictions", apiKey, {
          method: "POST",
          body: JSON.stringify(body),
        });
        lastStatus = res.status;
        lastData = res.data;
        if (!res.ok) {
          const detail = extractChannexErrorDetail(res.data);
          return {
            ok: false,
            mode: "live",
            httpStatus: res.status,
            message: `Channex rate push failed (HTTP ${res.status})${detail ? `: ${detail}` : "."}`,
            pushedCount: pushedTotal,
            rawResponse: res.data,
          };
        }
        pushedTotal += batch.length;
      }
      return {
        ok: true,
        mode: "live",
        httpStatus: lastStatus,
        message: `Pushed ${pushedTotal} rate updates to Channex.`,
        pushedCount: pushedTotal,
        rawResponse: lastData,
      };
    } catch (error) {
      return {
        ok: false,
        mode: "live",
        httpStatus: 502,
        message: error instanceof Error ? error.message : "Channex network error.",
        pushedCount: pushedTotal,
      };
    }
  }

  async fetchExternalListings(input: {
    propertyId: string;
    apiKey?: string | null;
  }): Promise<{ mode: "live" | "simulated"; listings: OtaExternalListing[] }> {
    const { apiKey } = resolveApiConfig(input.apiKey);
    if (!apiKey) {
      return {
        mode: "simulated",
        listings: [
          {
            externalRoomTypeId: `chx-rt-suite-${input.propertyId.slice(-4)}`,
            externalRoomTypeName: "Executive Pool Suite",
            externalRatePlanId: `chx-rp-suite-cp-${input.propertyId.slice(-4)}`,
            externalRatePlanName: "BAR • Breakfast Included",
          },
          {
            externalRoomTypeId: `chx-rt-deluxe-${input.propertyId.slice(-4)}`,
            externalRoomTypeName: "Deluxe King City View",
            externalRatePlanId: `chx-rp-deluxe-ep-${input.propertyId.slice(-4)}`,
            externalRatePlanName: "BAR • Room Only",
          },
          {
            externalRoomTypeId: `chx-rt-std-${input.propertyId.slice(-4)}`,
            externalRoomTypeName: "Standard Double",
            externalRatePlanId: `chx-rp-std-ep-${input.propertyId.slice(-4)}`,
            externalRatePlanName: "BAR • Room Only",
          },
        ],
      };
    }

    const [rtRes, rpRes] = await Promise.all([
      channexFetch(
        `/room_types?filter[property_id]=${encodeURIComponent(input.propertyId)}&pagination[limit]=100`,
        apiKey,
      ),
      channexFetch(
        `/rate_plans?filter[property_id]=${encodeURIComponent(input.propertyId)}&pagination[limit]=100`,
        apiKey,
      ),
    ]);

    const roomTypes = new Map<string, string>();
    const rtData = (rtRes.data as { data?: Array<{ id: string; attributes?: { title?: string } }> })?.data ?? [];
    for (const rt of rtData) {
      roomTypes.set(rt.id, rt.attributes?.title ?? rt.id);
    }

    const rpData =
      (
        rpRes.data as {
          data?: Array<{
            id: string;
            attributes?: { title?: string; room_type_id?: string };
            relationships?: { room_type?: { data?: { id?: string } } };
          }>;
        }
      )?.data ?? [];

    const listings: OtaExternalListing[] = rpData.map((rp) => {
      const rtId =
        rp.attributes?.room_type_id ?? rp.relationships?.room_type?.data?.id ?? "unknown-room-type";
      return {
        externalRoomTypeId: rtId,
        externalRoomTypeName: roomTypes.get(rtId) ?? rtId,
        externalRatePlanId: rp.id,
        externalRatePlanName: rp.attributes?.title ?? rp.id,
      };
    });

    return { mode: "live", listings };
  }

  async fetchBookingRevision(input: {
    revisionId: string;
    apiKey?: string | null;
  }): Promise<OtaBookingRevisionPayload | null> {
    const { apiKey } = resolveApiConfig(input.apiKey);
    if (!apiKey) return null;

    const res = await channexFetch(
      `/booking_revisions/${encodeURIComponent(input.revisionId)}`,
      apiKey,
    );
    if (!res.ok || !res.data || typeof res.data !== "object") return null;

    const envelope = res.data as { data?: Record<string, unknown> };
    const record = envelope.data ?? (res.data as Record<string, unknown>);
    return parseBookingRevisionData(input.revisionId, record);
  }

  async fetchBookingRevisionsFeed(input: {
    apiKey?: string | null;
  } = {}): Promise<{ mode: "live" | "simulated"; revisions: OtaBookingRevisionPayload[] }> {
    const { apiKey } = resolveApiConfig(input.apiKey);
    if (!apiKey) {
      return { mode: "simulated", revisions: [] };
    }

    const res = await channexFetch("/booking_revisions/feed", apiKey);
    if (!res.ok || !res.data || typeof res.data !== "object") {
      return { mode: "live", revisions: [] };
    }

    const items = (res.data as { data?: Array<Record<string, unknown>> }).data ?? [];
    const revisions = items
      .map((item) => {
        const revId = typeof item.id === "string" ? item.id : "";
        return parseBookingRevisionData(revId || `feed-${Date.now()}`, item);
      })
      .filter((r) => Boolean(r.propertyId && r.bookingId));

    return { mode: "live", revisions };
  }

  async acknowledgeBookingRevision(input: {
    revisionId: string;
    apiKey?: string | null;
  }): Promise<{ ok: boolean; mode: "live" | "simulated" }> {
    const { apiKey } = resolveApiConfig(input.apiKey);
    if (!apiKey) return { ok: true, mode: "simulated" };

    const res = await channexFetch(
      `/booking_revisions/${encodeURIComponent(input.revisionId)}/ack`,
      apiKey,
      { method: "POST", body: "{}" },
    );
    return { ok: res.ok, mode: "live" };
  }

  async listProperties(input: {
    apiKey?: string | null;
  } = {}): Promise<{
    mode: "live" | "simulated";
    properties: Array<{ id: string; title: string; currency: string; country: string }>;
  }> {
    const { apiKey } = resolveApiConfig(input.apiKey);
    if (!apiKey) {
      return { mode: "simulated", properties: [] };
    }
    const res = await channexFetch("/properties?pagination[limit]=100", apiKey);
    const items =
      (
        res.data as {
          data?: Array<{
            id: string;
            attributes?: { title?: string; currency?: string; country?: string };
          }>;
        } | null
      )?.data ?? [];
    return {
      mode: "live",
      properties: items.map((p) => ({
        id: p.id,
        title: p.attributes?.title ?? p.id,
        currency: p.attributes?.currency ?? "INR",
        country: p.attributes?.country ?? "IN",
      })),
    };
  }

  async createProperty(input: {
    title: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    currency?: string;
    country?: string;
    timezone?: string;
    apiKey?: string | null;
  }): Promise<{
    ok: boolean;
    mode: "live" | "simulated";
    id: string | null;
    title: string;
    message: string;
  }> {
    const { apiKey } = resolveApiConfig(input.apiKey);
    if (!apiKey) {
      const slug = input.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 16);
      return {
        ok: true,
        mode: "simulated",
        id: `sim-prop-${slug}-${Date.now().toString(36)}`,
        title: input.title,
        message: `Simulated Channex property creation for "${input.title}".`,
      };
    }

    const res = await channexFetch("/properties", apiKey, {
      method: "POST",
      body: JSON.stringify({
        property: {
          title: input.title,
          currency: input.currency ?? "INR",
          country: input.country ?? "IN",
          timezone: input.timezone ?? "Asia/Kolkata",
          property_type: "hotel",
          ...(input.email ? { email: input.email } : {}),
          ...(input.phone ? { phone: input.phone } : {}),
          ...(input.address ? { address: input.address } : {}),
        },
      }),
    });

    const createdId = (res.data as { data?: { id?: string } } | null)?.data?.id ?? null;
    return {
      ok: res.ok && Boolean(createdId),
      mode: "live",
      id: createdId,
      title: input.title,
      message: res.ok
        ? `Created Channex property "${input.title}".`
        : `Channex properties error (HTTP ${res.status}): ${JSON.stringify(res.data)}`,
    };
  }

  async listRoomTypes(input: {
    propertyId: string;
    apiKey?: string | null;
  }): Promise<{ mode: "live" | "simulated"; roomTypes: Array<{ id: string; title: string }> }> {
    const { apiKey } = resolveApiConfig(input.apiKey);
    if (!apiKey) {
      return { mode: "simulated", roomTypes: [] };
    }
    const rtRes = await channexFetch(
      `/room_types?filter[property_id]=${encodeURIComponent(input.propertyId)}&pagination[limit]=100`,
      apiKey,
    );
    const rtData =
      (rtRes.data as { data?: Array<{ id: string; attributes?: { title?: string } }> } | null)
        ?.data ?? [];
    return {
      mode: "live",
      roomTypes: rtData.map((rt) => ({
        id: rt.id,
        title: rt.attributes?.title ?? rt.id,
      })),
    };
  }

  async createRoomType(input: {
    propertyId: string;
    title: string;
    countOfRooms: number;
    occAdults: number;
    occChildren: number;
    apiKey?: string | null;
  }): Promise<{ ok: boolean; mode: "live" | "simulated"; id: string | null; message: string }> {
    const { apiKey } = resolveApiConfig(input.apiKey);
    if (!apiKey) {
      const slug = input.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 16);
      return {
        ok: true,
        mode: "simulated",
        id: `sim-rt-${slug}-${input.propertyId.slice(-4)}`,
        message: `Simulated Channex room type creation for ${input.title}.`,
      };
    }

    const res = await channexFetch("/room_types", apiKey, {
      method: "POST",
      body: JSON.stringify({
        room_type: {
          property_id: input.propertyId,
          title: input.title,
          count_of_rooms: Math.max(1, input.countOfRooms),
          occ_adults: Math.max(1, input.occAdults),
          occ_children: Math.max(0, input.occChildren),
          occ_infants: 0,
          default_occupancy: Math.max(1, input.occAdults),
          room_kind: "room",
        },
      }),
    });

    const createdId = (res.data as { data?: { id?: string } } | null)?.data?.id ?? null;
    return {
      ok: res.ok && Boolean(createdId),
      mode: "live",
      id: createdId,
      message: res.ok
        ? `Created Channex room type "${input.title}".`
        : `Channex room_types error (HTTP ${res.status}): ${JSON.stringify(res.data)}`,
    };
  }

  async updateRoomTypeCount(input: {
    roomTypeId: string;
    countOfRooms: number;
    apiKey?: string | null;
  }): Promise<{ ok: boolean; mode: "live" | "simulated" }> {
    const { apiKey } = resolveApiConfig(input.apiKey);
    if (!apiKey) return { ok: true, mode: "simulated" };

    const res = await channexFetch(`/room_types/${encodeURIComponent(input.roomTypeId)}`, apiKey, {
      method: "PUT",
      body: JSON.stringify({
        room_type: {
          count_of_rooms: Math.max(1, input.countOfRooms),
        },
      }),
    });
    return { ok: res.ok, mode: "live" };
  }

  async createRatePlan(input: {
    propertyId: string;
    roomTypeId: string;
    title: string;
    currency?: string;
    mealType?: "none" | "breakfast" | "half_board" | "all_inclusive";
    occupancy: number;
    rate: number;
    apiKey?: string | null;
  }): Promise<{ ok: boolean; mode: "live" | "simulated"; id: string | null; message: string }> {
    const { apiKey } = resolveApiConfig(input.apiKey);
    if (!apiKey) {
      const slug = input.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 16);
      return {
        ok: true,
        mode: "simulated",
        id: `sim-rp-${slug}-${input.roomTypeId.slice(-4)}`,
        message: `Simulated Channex rate plan creation for ${input.title}.`,
      };
    }

    const res = await channexFetch("/rate_plans", apiKey, {
      method: "POST",
      body: JSON.stringify({
        rate_plan: {
          property_id: input.propertyId,
          room_type_id: input.roomTypeId,
          title: input.title,
          currency: input.currency ?? "INR",
          sell_mode: "per_room",
          rate_mode: "manual",
          meal_type: input.mealType ?? "none",
          options: [
            {
              occupancy: Math.max(1, input.occupancy),
              is_primary: true,
              // Channex /rate_plans expects integer minor units (paise for INR): ₹5999 -> 599900
              rate: Math.max(100, Math.round(input.rate * 100)),
            },
          ],
        },
      }),
    });

    const createdId = (res.data as { data?: { id?: string } } | null)?.data?.id ?? null;
    return {
      ok: res.ok && Boolean(createdId),
      mode: "live",
      id: createdId,
      message: res.ok
        ? `Created Channex rate plan "${input.title}".`
        : `Channex rate_plans error (HTTP ${res.status}): ${JSON.stringify(res.data)}`,
    };
  }
}

export const channexAdapter = new ChannexAdapter();
export { parseBookingRevisionData };
