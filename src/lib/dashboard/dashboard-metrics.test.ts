import { describe, expect, it } from "vitest";
import {
  calculateDashboardMetrics,
  dashboardRange,
  type DashboardSnapshot,
} from "./dashboard-metrics";

const now = new Date("2026-12-09T05:00:00.000Z");

describe("dashboard metrics", () => {
  it("uses India-local date boundaries for dashboard filters", () => {
    expect(dashboardRange("today", now)).toEqual({
      startDate: "2026-12-09",
      endDate: "2026-12-09",
    });
    expect(dashboardRange("7d", now).startDate).toBe("2026-12-03");
    expect(dashboardRange("month", now).startDate).toBe("2026-12-01");
  });

  it("uses current inventory and excludes unrecorded or unauthorized advances", () => {
    const snapshot: DashboardSnapshot = {
      generatedAt: now.toISOString(),
      hotels: [
        { id: "hotel-1", name: "V Convention", code: "VCH" },
        { id: "hotel-2", name: "V Convention Annex", code: "VCA" },
      ],
      rooms: [
        {
          hotelId: "hotel-1",
          roomId: "room-1",
          roomNumber: "101",
          categoryName: "Standard",
          status: "available",
          isActive: true,
        },
        {
          hotelId: "hotel-1",
          roomId: "room-2",
          roomNumber: "102",
          categoryName: "Standard",
          status: "occupied",
          isActive: true,
        },
        {
          hotelId: "hotel-1",
          roomId: "room-3",
          roomNumber: "103",
          categoryName: "Suite",
          status: "available",
          isActive: false,
        },
        {
          hotelId: "hotel-2",
          roomId: "room-4",
          roomNumber: "201",
          categoryName: "Deluxe",
          status: "available",
          isActive: true,
        },
      ],
      reservations: [
        {
          id: "walk-in-row",
          walkInId: "walk-in-id",
          bookingCode: "VC-1",
          guestName: "Guest One",
          hotelId: "hotel-1",
          hotelName: "V Convention",
          roomId: "room-1",
          roomNumber: "101",
          categoryName: "Standard",
          sourceLabel: "Walk-In",
          checkInDate: "2026-12-09",
          checkOutDate: "2026-12-10",
          createdAt: "2026-12-09T04:00:00.000Z",
          advanceAmount: 1250,
          paymentMode: "upi",
          paymentLabel: "Paid (UPI)",
          status: "checked_in",
          statusLabel: "Checked In",
          statusFilterKey: "checked-in",
          isPendingPayment: false,
        },
        {
          id: "allocation-row",
          walkInId: null,
          bookingCode: "VC-2",
          guestName: "Guest Two",
          hotelId: "hotel-1",
          hotelName: "V Convention",
          roomId: "room-2",
          roomNumber: "102",
          categoryName: "Standard",
          sourceLabel: "Booking.com",
          checkInDate: "2026-12-09",
          checkOutDate: "2026-12-12",
          createdAt: "2026-12-09T04:30:00.000Z",
          advanceAmount: 3000,
          paymentMode: "upi",
          paymentLabel: "Paid (UPI)",
          status: "confirmed",
          statusLabel: "Confirmed",
          statusFilterKey: "confirmed",
          isPendingPayment: false,
        },
        {
          id: "unauthorized-payment-row",
          walkInId: "walk-in-id-2",
          bookingCode: "VC-3",
          guestName: "Guest Three",
          hotelId: "hotel-2",
          hotelName: "V Convention Annex",
          roomId: "room-4",
          roomNumber: "201",
          categoryName: "Deluxe",
          sourceLabel: "Expedia",
          checkInDate: "2026-12-09",
          checkOutDate: "2026-12-11",
          createdAt: "2026-12-09T04:45:00.000Z",
          advanceAmount: 5000,
          paymentMode: "cash",
          paymentLabel: "Paid (Cash)",
          status: "confirmed",
          statusLabel: "Confirmed",
          statusFilterKey: "confirmed",
          isPendingPayment: false,
        },
      ],
      paymentHotelIds: ["hotel-1"],
      channels: [],
      inspections: [],
    };

    const metrics = calculateDashboardMetrics(snapshot, "today", "all", now);
    expect(metrics).toMatchObject({
      hotelCount: 2,
      totalRooms: 3,
      availableRooms: 2,
      occupiedRooms: 1,
      bookingsInPeriod: 3,
      recordedAdvances: 1250,
      paymentTotals: { upi: 1250, card: 0, cash: 0 },
    });
    expect(metrics.bookingSources).toEqual([
      { label: "Walk-In", count: 1 },
      { label: "Booking.com", count: 1 },
      { label: "Expedia", count: 1 },
    ]);
    expect(calculateDashboardMetrics(snapshot, "today", "hotel-2", now).recordedAdvances).toBe(0);
  });
});
