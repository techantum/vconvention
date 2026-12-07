import { asc, desc, eq, inArray } from "drizzle-orm";
import { Suspense } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requirePageSession } from "@/lib/auth/session";
import { DEFAULT_BRANDING_THEME } from "@/lib/branding/theme";
import { db } from "@/lib/db/client";
import {
  hotels,
  roomInspectionVerificationItems,
  roomInspectionsVerifications,
} from "@/lib/db/domain-schema";
import { getBrandingForTheme } from "@/server/services/branding-service";
import {
  RoomInspectionsClient,
  type InspectionHotelOption,
  type RoomInspectionRecord,
} from "./room-inspections-client";

function initialsFor(name: string | null | undefined) {
  const parts = (name ?? "SA").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

async function loadInitialInspections(): Promise<RoomInspectionRecord[]> {
  const rows = await db
    .select({
      id: roomInspectionsVerifications.id,
      hotelId: roomInspectionsVerifications.hotelId,
      hotelName: hotels.name,
      hotelCode: hotels.code,
      roomId: roomInspectionsVerifications.roomId,
      roomNumber: roomInspectionsVerifications.roomNumber,
      categoryId: roomInspectionsVerifications.categoryId,
      categoryName: roomInspectionsVerifications.categoryName,
      inspectionType: roomInspectionsVerifications.inspectionType,
      guestName: roomInspectionsVerifications.guestName,
      reservationRef: roomInspectionsVerifications.reservationRef,
      inspectedByName: roomInspectionsVerifications.inspectedByName,
      overallStatus: roomInspectionsVerifications.overallStatus,
      remarks: roomInspectionsVerifications.remarks,
      createdAt: roomInspectionsVerifications.createdAt,
      updatedAt: roomInspectionsVerifications.updatedAt,
    })
    .from(roomInspectionsVerifications)
    .innerJoin(hotels, eq(roomInspectionsVerifications.hotelId, hotels.id))
    .orderBy(desc(roomInspectionsVerifications.createdAt));

  const ids = rows.map((r) => r.id);
  const itemRows =
    ids.length > 0
      ? await db
          .select()
          .from(roomInspectionVerificationItems)
          .where(inArray(roomInspectionVerificationItems.verificationId, ids))
      : [];

  const itemsByInspection = new Map<string, typeof itemRows>();
  for (const item of itemRows) {
    const list = itemsByInspection.get(item.verificationId) ?? [];
    list.push(item);
    itemsByInspection.set(item.verificationId, list);
  }

  return rows.map((row) => {
    const items = itemsByInspection.get(row.id) ?? [];
    return {
      ...row,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      checklistTotal: items.length,
      checklistVerified: items.filter((i) => i.conditionStatus === "Verified").length,
      items,
    };
  });
}

async function loadActiveHotels(): Promise<InspectionHotelOption[]> {
  return db
    .select({ id: hotels.id, code: hotels.code, name: hotels.name })
    .from(hotels)
    .where(eq(hotels.status, "active"))
    .orderBy(asc(hotels.name));
}

async function RoomInspectionsContent() {
  const session = await requirePageSession();
  const [branding, initialInspections, initialHotels] = await Promise.all([
    getBrandingForTheme().catch(() => DEFAULT_BRANDING_THEME),
    loadInitialInspections().catch(() => []),
    loadActiveHotels().catch(() => []),
  ]);

  return (
    <DashboardShell
      branding={branding}
      activeGroupId="hotel-management"
      activeHref="/dashboard/room-inspections"
      userInitials={initialsFor(session.user.name)}
    >
      <RoomInspectionsClient
        initialInspections={initialInspections}
        initialHotels={initialHotels}
      />
    </DashboardShell>
  );
}

export default function RoomInspectionsPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-on-surface-muted">Loading room inspections...</p>}>
      <RoomInspectionsContent />
    </Suspense>
  );
}
