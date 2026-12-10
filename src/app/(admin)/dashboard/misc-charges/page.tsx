import { desc, eq, inArray } from "drizzle-orm";
import { Suspense } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requirePageSession } from "@/lib/auth/session";
import { DEFAULT_BRANDING_THEME } from "@/lib/branding/theme";
import { db } from "@/lib/db/client";
import { hotels, miscellaneousCharges } from "@/lib/db/domain-schema";
import { getBrandingForTheme } from "@/server/services/branding-service";
import {
  allowedMiscChargeHotels,
  requireMiscChargesAccess,
} from "@/server/services/misc-charges-service";
import { loadActiveHotels, loadInitialInspections } from "../room-inspections/inspection-data";
import { MiscChargesClient, type MiscChargeRecord } from "./misc-charges-client";

function initialsFor(name: string | null | undefined) {
  const parts = (name ?? "SA").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

async function loadInitialMiscCharges(allowedHotels: "all" | string[]): Promise<MiscChargeRecord[]> {
  if (allowedHotels !== "all" && allowedHotels.length === 0) {
    return [];
  }

  const rows = await db
    .select({
      id: miscellaneousCharges.id,
      chargeCode: miscellaneousCharges.chargeCode,
      hotelId: miscellaneousCharges.hotelId,
      hotelName: hotels.name,
      hotelCode: hotels.code,
      roomId: miscellaneousCharges.roomId,
      roomNumber: miscellaneousCharges.roomNumber,
      bookingRef: miscellaneousCharges.bookingRef,
      guestName: miscellaneousCharges.guestName,
      inspectionItemId: miscellaneousCharges.inspectionItemId,
      chargeCategory: miscellaneousCharges.chargeCategory,
      description: miscellaneousCharges.description,
      quantity: miscellaneousCharges.quantity,
      unitRate: miscellaneousCharges.unitRate,
      gstRate: miscellaneousCharges.gstRate,
      amount: miscellaneousCharges.amount,
      folioStatus: miscellaneousCharges.folioStatus,
      createdAt: miscellaneousCharges.createdAt,
    })
    .from(miscellaneousCharges)
    .innerJoin(hotels, eq(miscellaneousCharges.hotelId, hotels.id))
    .where(allowedHotels !== "all" ? inArray(miscellaneousCharges.hotelId, allowedHotels) : undefined)
    .orderBy(desc(miscellaneousCharges.createdAt));

  return rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
  }));
}

async function MiscChargesContent() {
  const session = await requirePageSession();
  const access = await requireMiscChargesAccess(session.user.id).catch(() => null);
  const allowedHotels = access ? allowedMiscChargeHotels(access) : [];

  const [branding, allInspections, initialCharges, allHotels] = await Promise.all([
    getBrandingForTheme().catch(() => DEFAULT_BRANDING_THEME),
    loadInitialInspections().catch(() => []),
    loadInitialMiscCharges(allowedHotels).catch(() => []),
    loadActiveHotels().catch(() => []),
  ]);

  const initialInspections =
    allowedHotels === "all"
      ? allInspections
      : allInspections.filter((i) => allowedHotels.includes(i.hotelId));
  const initialHotels =
    allowedHotels === "all"
      ? allHotels
      : allHotels.filter((h) => allowedHotels.includes(h.id));

  return (
    <DashboardShell
      branding={branding}
      activeGroupId="hotel-management"
      activeHref="/dashboard/misc-charges"
      userInitials={initialsFor(session.user.name)}
    >
      <MiscChargesClient
        initialInspections={initialInspections}
        initialCharges={initialCharges}
        initialHotels={initialHotels}
      />
    </DashboardShell>
  );
}

export default function MiscChargesPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-on-surface-muted">Loading miscellaneous charges...</p>}>
      <MiscChargesContent />
    </Suspense>
  );
}
