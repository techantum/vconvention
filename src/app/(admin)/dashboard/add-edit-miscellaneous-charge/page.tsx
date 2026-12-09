import { asc, desc, eq } from "drizzle-orm";
import { Suspense } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requirePageSession } from "@/lib/auth/session";
import { DEFAULT_BRANDING_THEME } from "@/lib/branding/theme";
import { db } from "@/lib/db/client";
import {
  hotels,
  miscellaneousCharges,
  roomAssetsAmenities,
  roomInspectionVerificationItems,
  roomInspectionsVerifications,
  rooms,
  walkInBookings,
} from "@/lib/db/domain-schema";
import { getBrandingForTheme } from "@/server/services/branding-service";
import {
  allowedMiscChargeHotels,
  requireMiscChargesAccess,
} from "@/server/services/misc-charges-service";
import {
  AddEditMiscChargeClient,
  type BookingRoomOption,
  type PrefilledInspectionCharge,
} from "./add-edit-misc-charge-client";
import type { MiscChargeRecord } from "../misc-charges/misc-charges-client";

function initialsFor(name: string | null | undefined) {
  const parts = (name ?? "SA").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

async function loadFormContext(allowedHotels: "all" | string[]): Promise<{
  bookingRoomOptions: BookingRoomOption[];
  existingCharges: MiscChargeRecord[];
  inspectionItems: PrefilledInspectionCharge[];
}> {
  if (allowedHotels !== "all" && allowedHotels.length === 0) {
    return { bookingRoomOptions: [], existingCharges: [], inspectionItems: [] };
  }

  const [bookingRows, roomRows, chargeRows, inspItemRows] = await Promise.all([
    db
      .select({
        id: walkInBookings.id,
        hotelId: walkInBookings.hotelId,
        hotelName: hotels.name,
        roomId: walkInBookings.roomId,
        roomNumber: rooms.roomNumber,
        bookingCode: walkInBookings.bookingCode,
        guestName: walkInBookings.guestName,
      })
      .from(walkInBookings)
      .innerJoin(hotels, eq(walkInBookings.hotelId, hotels.id))
      .innerJoin(rooms, eq(walkInBookings.roomId, rooms.id))
      .orderBy(desc(walkInBookings.createdAt)),
    db
      .select({
        roomId: rooms.id,
        hotelId: rooms.hotelId,
        hotelName: hotels.name,
        roomNumber: rooms.roomNumber,
      })
      .from(rooms)
      .innerJoin(hotels, eq(rooms.hotelId, hotels.id))
      .orderBy(asc(hotels.name), asc(rooms.roomNumber)),
    db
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
      .orderBy(desc(miscellaneousCharges.createdAt)),
    db
      .select({
        inspectionItemId: roomInspectionVerificationItems.id,
        hotelId: roomInspectionsVerifications.hotelId,
        roomId: roomInspectionsVerifications.roomId,
        roomNumber: roomInspectionsVerifications.roomNumber,
        guestName: roomInspectionsVerifications.guestName,
        reservationRef: roomInspectionsVerifications.reservationRef,
        itemName: roomInspectionVerificationItems.itemName,
        conditionStatus: roomInspectionVerificationItems.conditionStatus,
        expectedQuantity: roomInspectionVerificationItems.expectedQuantity,
        observedQuantity: roomInspectionVerificationItems.observedQuantity,
        remarks: roomInspectionVerificationItems.remarks,
        replacementCost: roomAssetsAmenities.replacementCost,
      })
      .from(roomInspectionVerificationItems)
      .innerJoin(
        roomInspectionsVerifications,
        eq(roomInspectionVerificationItems.verificationId, roomInspectionsVerifications.id),
      )
      .leftJoin(
        roomAssetsAmenities,
        eq(roomInspectionVerificationItems.itemId, roomAssetsAmenities.id),
      ),
  ]);

  const matchesHotel = (hotelId: string) =>
    allowedHotels === "all" || allowedHotels.includes(hotelId);

  const bookingRoomOptions: BookingRoomOption[] = [
    ...bookingRows.filter((b) => matchesHotel(b.hotelId)).map((b) => ({
      key: `booking:${b.id}`,
      hotelId: b.hotelId,
      hotelName: b.hotelName,
      roomId: b.roomId,
      roomNumber: b.roomNumber,
      bookingRef: b.bookingCode,
      guestName: b.guestName,
      label: `#${b.bookingCode} • Room ${b.roomNumber} (${b.guestName})`,
    })),
    ...roomRows.filter((r) => matchesHotel(r.hotelId)).map((r) => ({
      key: `room:${r.roomId}`,
      hotelId: r.hotelId,
      hotelName: r.hotelName,
      roomId: r.roomId,
      roomNumber: r.roomNumber,
      bookingRef: null,
      guestName: null,
      label: `Room ${r.roomNumber} • ${r.hotelName}`,
    })),
  ];

  const existingCharges: MiscChargeRecord[] = chargeRows
    .filter((r) => matchesHotel(r.hotelId))
    .map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    }));

  const inspectionItems: PrefilledInspectionCharge[] = inspItemRows
    .filter((i) => matchesHotel(i.hotelId))
    .map((i) => ({
      inspectionItemId: i.inspectionItemId,
      hotelId: i.hotelId,
      roomId: i.roomId,
      roomNumber: i.roomNumber,
      guestName: i.guestName,
      bookingRef: i.reservationRef,
      itemName: i.itemName,
      conditionStatus: i.conditionStatus,
      quantity: Math.max(1, i.expectedQuantity - i.observedQuantity),
      unitRate: i.replacementCost ?? 0,
      remarks: i.remarks,
    }));

  return { bookingRoomOptions, existingCharges, inspectionItems };
}

async function AddEditMiscChargeContent() {
  const session = await requirePageSession();
  const access = await requireMiscChargesAccess(session.user.id).catch(() => null);
  const allowedHotels = access ? allowedMiscChargeHotels(access) : [];

  const [branding, ctx] = await Promise.all([
    getBrandingForTheme().catch(() => DEFAULT_BRANDING_THEME),
    loadFormContext(allowedHotels).catch(() => ({
      bookingRoomOptions: [],
      existingCharges: [],
      inspectionItems: [],
    })),
  ]);

  return (
    <DashboardShell
      branding={branding}
      activeGroupId="hotel-management"
      activeHref="/dashboard/misc-charges"
      userInitials={initialsFor(session.user.name)}
    >
      <AddEditMiscChargeClient
        bookingRoomOptions={ctx.bookingRoomOptions}
        existingCharges={ctx.existingCharges}
        inspectionItems={ctx.inspectionItems}
      />
    </DashboardShell>
  );
}

export default function AddEditMiscChargePage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-on-surface-muted">Loading charge form...</p>}>
      <AddEditMiscChargeContent />
    </Suspense>
  );
}
