import { desc, eq, inArray } from "drizzle-orm";
import { Suspense } from "react";
import { requirePageSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { miscellaneousCharges, rooms, walkInBookings } from "@/lib/db/domain-schema";
import {
  allowedMiscChargeHotels,
  requireMiscChargesAccess,
} from "@/server/services/misc-charges-service";
import { ReservationPageShell } from "../reservation-page-shell";
import {
  GenerateInvoiceClient,
  type InvoiceBookingOption,
} from "./generate-invoice-client";

export const instant = false;

async function loadInvoiceBookings(): Promise<InvoiceBookingOption[]> {
  const session = await requirePageSession();
  const access = await requireMiscChargesAccess(session.user.id).catch(() => null);
  const allowedHotels = access ? allowedMiscChargeHotels(access) : [];
  if (allowedHotels !== "all" && allowedHotels.length === 0) {
    return [];
  }

  const [bookingRows, chargeRows] = await Promise.all([
    db
      .select({
        id: walkInBookings.id,
        hotelId: walkInBookings.hotelId,
        bookingCode: walkInBookings.bookingCode,
        guestName: walkInBookings.guestName,
        roomNumber: rooms.roomNumber,
        roomTariff: walkInBookings.roomTariff,
        gstAmount: walkInBookings.gstAmount,
        totalPayable: walkInBookings.totalPayable,
      })
      .from(walkInBookings)
      .innerJoin(rooms, eq(walkInBookings.roomId, rooms.id))
      .where(allowedHotels !== "all" ? inArray(walkInBookings.hotelId, allowedHotels) : undefined)
      .orderBy(desc(walkInBookings.createdAt)),
    db
      .select({
        bookingRef: miscellaneousCharges.bookingRef,
        amount: miscellaneousCharges.amount,
        folioStatus: miscellaneousCharges.folioStatus,
      })
      .from(miscellaneousCharges)
      .where(
        allowedHotels !== "all"
          ? inArray(miscellaneousCharges.hotelId, allowedHotels)
          : undefined,
      ),
  ]);

  const miscByBooking = new Map<string, { total: number; count: number }>();
  for (const charge of chargeRows) {
    if (!charge.bookingRef) continue;
    if (charge.folioStatus !== "Posted to Folio" && charge.folioStatus !== "Unpaid") continue;
    const prev = miscByBooking.get(charge.bookingRef) ?? { total: 0, count: 0 };
    miscByBooking.set(charge.bookingRef, {
      total: prev.total + charge.amount,
      count: prev.count + 1,
    });
  }

  return bookingRows.map((b) => {
    const misc = miscByBooking.get(b.bookingCode) ?? { total: 0, count: 0 };
    return {
      id: b.id,
      bookingCode: b.bookingCode,
      guestName: b.guestName,
      roomNumber: b.roomNumber,
      roomTariff: Number(b.roomTariff ?? 0),
      gstAmount: Number(b.gstAmount ?? 0),
      totalPayable: Number(b.totalPayable ?? 0),
      miscChargesTotal: misc.total,
      miscChargesCount: misc.count,
    };
  });
}

async function GenerateInvoiceContent() {
  const bookings = await loadInvoiceBookings().catch(() => []);
  return <GenerateInvoiceClient bookings={bookings} />;
}

export default function GenerateEditInvoicePage() {
  return (
    <ReservationPageShell activeHref="/dashboard/generate-edit-invoice">
      <Suspense
        fallback={
          <p className="p-6 text-sm text-on-surface-muted">Loading invoice details...</p>
        }
      >
        <GenerateInvoiceContent />
      </Suspense>
    </ReservationPageShell>
  );
}
