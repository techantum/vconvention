import { describe, expect, it } from "vitest";
import {
  blockOverlapsStay,
  blocksOverlap,
  computeRoomAvailabilityState,
  detectOtaInventoryConflict,
  isValidStatusTransition,
  parseIsoDate,
  staysOverlap,
} from "@/lib/rooms/rules";

describe("M03 room status transition rules", () => {
  it("allows valid SOW transitions", () => {
    expect(isValidStatusTransition("available", "reserved")).toBe(true);
    expect(isValidStatusTransition("available", "occupied")).toBe(true);
    expect(isValidStatusTransition("available", "cleaning")).toBe(true);
    expect(isValidStatusTransition("available", "maintenance")).toBe(true);
    expect(isValidStatusTransition("reserved", "occupied")).toBe(true);
    expect(isValidStatusTransition("reserved", "available")).toBe(true);
    expect(isValidStatusTransition("occupied", "cleaning")).toBe(true);
    expect(isValidStatusTransition("occupied", "maintenance")).toBe(true);
    expect(isValidStatusTransition("cleaning", "available")).toBe(true);
    expect(isValidStatusTransition("maintenance", "cleaning")).toBe(true);
    expect(isValidStatusTransition("maintenance", "available")).toBe(true);
  });

  it("blocks invalid SOW transitions and no-op transitions", () => {
    expect(isValidStatusTransition("occupied", "available")).toBe(false);
    expect(isValidStatusTransition("occupied", "reserved")).toBe(false);
    expect(isValidStatusTransition("cleaning", "occupied")).toBe(false);
    expect(isValidStatusTransition("maintenance", "occupied")).toBe(false);
    expect(isValidStatusTransition("available", "available")).toBe(false);
  });
});

describe("M03 date-range overlap and availability calculations", () => {
  it("validates ISO calendar dates accurately", () => {
    expect(parseIsoDate("2026-12-04")).not.toBeNull();
    expect(parseIsoDate("2026-02-30")).toBeNull();
    expect(parseIsoDate("not-a-date")).toBeNull();
  });

  it("allows back-to-back stays on checkout/checkin day and rejects overlapping stays", () => {
    expect(staysOverlap("2026-12-04", "2026-12-06", "2026-12-06", "2026-12-08")).toBe(false);
    expect(staysOverlap("2026-12-04", "2026-12-07", "2026-12-06", "2026-12-08")).toBe(true);
    expect(staysOverlap("2026-12-05", "2026-12-06", "2026-12-04", "2026-12-08")).toBe(true);
  });

  it("handles inclusive maintenance blocks against stays and other blocks", () => {
    expect(blocksOverlap("2026-12-05", "2026-12-06", "2026-12-06", "2026-12-07")).toBe(true);
    expect(blocksOverlap("2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08")).toBe(false);

    // Block on Dec 5..5 overlaps stay Dec 4..6, does not overlap Dec 6..8 or Dec 3..5
    expect(blockOverlapsStay("2026-12-05", "2026-12-05", "2026-12-04", "2026-12-06")).toBe(true);
    expect(blockOverlapsStay("2026-12-05", "2026-12-05", "2026-12-06", "2026-12-08")).toBe(false);
    expect(blockOverlapsStay("2026-12-05", "2026-12-05", "2026-12-03", "2026-12-05")).toBe(false);
  });

  it("computes effective availability state from blocks, allocations, and status", () => {
    const room = { id: "r1", status: "available" as const, isActive: true };
    const allocations = [
      {
        roomId: "r1",
        checkInDate: "2026-12-10",
        checkOutDate: "2026-12-12",
        status: "confirmed" as const,
      },
    ];
    const blocks = [
      {
        roomId: "r1",
        startDate: "2026-12-15",
        endDate: "2026-12-16",
        status: "active" as const,
      },
    ];

    expect(
      computeRoomAvailabilityState(room, "2026-12-04", "2026-12-06", allocations, blocks, "2026-12-04"),
    ).toBe("available");
    expect(
      computeRoomAvailabilityState(room, "2026-12-11", "2026-12-13", allocations, blocks, "2026-12-04"),
    ).toBe("reserved");
    expect(
      computeRoomAvailabilityState(room, "2026-12-14", "2026-12-16", allocations, blocks, "2026-12-04"),
    ).toBe("blocked");
  });

  it("detects OTA inventory conflicts without overwriting central inventory", () => {
    expect(detectOtaInventoryConflict(5, 5).hasConflict).toBe(false);
    const conflict = detectOtaInventoryConflict(3, 5);
    expect(conflict.hasConflict).toBe(true);
    expect(conflict.details).toContain("over-reported by 2");
    expect(conflict.details).toContain("Central inventory preserved");
  });
});
