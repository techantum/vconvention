import { describe, expect, it } from "vitest";
import {
  findRoomAvailabilityConflict,
  formatRoomConflictWarning,
  isRoomAvailableForRange,
  type RoomOccupiedWindow,
} from "@/lib/reservations/availability";

const sampleWindows: RoomOccupiedWindow[] = [
  {
    kind: "booking",
    roomId: "room-101",
    bookingCode: "RES-1042",
    guestName: "Aarav Sharma",
    checkInDate: "2026-12-12",
    checkOutDate: "2026-12-15",
  },
  {
    kind: "booking",
    roomId: "room-102",
    bookingCode: "WLK-2099",
    guestName: "Priya Nair",
    checkInDate: "2026-12-10",
    checkOutDate: "2026-12-14",
  },
  {
    kind: "block",
    roomId: "room-103",
    bookingCode: "ROOM BLOCK",
    guestName: "maintenance",
    checkInDate: "2026-12-18",
    checkOutDate: "2026-12-19",
  },
];

describe("edit reservation room availability conflict check", () => {
  it("detects overlapping bookings when extending check-in or check-out dates", () => {
    // Extends check-out into RES-1042 (Dec 12 - Dec 15)
    const conflict = findRoomAvailabilityConflict({
      roomId: "room-101",
      checkInDate: "2026-12-10",
      checkOutDate: "2026-12-13",
      windows: sampleWindows,
    });
    expect(conflict).not.toBeNull();
    expect(conflict?.bookingCode).toBe("RES-1042");
    expect(
      isRoomAvailableForRange({
        roomId: "room-101",
        checkInDate: "2026-12-10",
        checkOutDate: "2026-12-13",
        windows: sampleWindows,
      }),
    ).toBe(false);

    // Enclosing range spanning entirely across another booking
    const enclosing = findRoomAvailabilityConflict({
      roomId: "room-101",
      checkInDate: "2026-12-11",
      checkOutDate: "2026-12-17",
      windows: sampleWindows,
    });
    expect(enclosing?.bookingCode).toBe("RES-1042");
  });

  it("allows back-to-back check-in/check-out handovers on the same room", () => {
    expect(
      isRoomAvailableForRange({
        roomId: "room-101",
        checkInDate: "2026-12-10",
        checkOutDate: "2026-12-12",
        windows: sampleWindows,
      }),
    ).toBe(true);

    expect(
      isRoomAvailableForRange({
        roomId: "room-101",
        checkInDate: "2026-12-15",
        checkOutDate: "2026-12-18",
        windows: sampleWindows,
      }),
    ).toBe(true);
  });

  it("checks conflicts against the newly selected room when switching rooms", () => {
    expect(
      findRoomAvailabilityConflict({
        roomId: "room-102",
        checkInDate: "2026-12-13",
        checkOutDate: "2026-12-16",
        windows: sampleWindows,
      })?.bookingCode,
    ).toBe("WLK-2099");

    expect(
      isRoomAvailableForRange({
        roomId: "room-104",
        checkInDate: "2026-12-10",
        checkOutDate: "2026-12-16",
        windows: sampleWindows,
      }),
    ).toBe(true);
  });

  it("detects active room blocks overlapping the date range", () => {
    const conflict = findRoomAvailabilityConflict({
      roomId: "room-103",
      checkInDate: "2026-12-17",
      checkOutDate: "2026-12-19",
      windows: sampleWindows,
    });
    expect(conflict?.kind).toBe("block");
    expect(formatRoomConflictWarning(conflict!, "103")).toContain("Room 103 is blocked");
  });

  it("formats clear warning messages for booking conflicts", () => {
    const msg = formatRoomConflictWarning(sampleWindows[0], "101");
    expect(msg).toContain("Room 101 already has another booking (RES-1042) for Aarav Sharma");
    expect(msg).toContain("2026-12-12 to 2026-12-15");
  });

  it("returns null for empty or inverted date ranges", () => {
    expect(
      findRoomAvailabilityConflict({
        roomId: "room-101",
        checkInDate: "2026-12-15",
        checkOutDate: "2026-12-15",
        windows: sampleWindows,
      }),
    ).toBeNull();
  });
});
