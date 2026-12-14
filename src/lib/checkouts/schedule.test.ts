import { describe, expect, it } from "vitest";
import { evaluateCheckoutSchedule } from "@/lib/checkouts/schedule";

describe("checkout schedule validation", () => {
  it("blocks overdue checkout without confirmation prompt when past checkout date", () => {
    const result = evaluateCheckoutSchedule({
      scheduledCheckOutDate: "2026-12-11",
      hotelCheckOutTime: "11:00",
      today: "2026-12-14",
      nowTime24: "11:59",
    });

    expect(result.allowed).toBe(false);
    expect(result.canOverride).toBe(false);
    expect(result.kind).toBe("past");
    expect(result.message).toBe(
      "Scheduled checkout date & time was 11 Dec 2026 • 11:00 AM, while today is 14 Dec 2026 (11:59 AM).",
    );
  });

  it("allows override confirmation for early checkout date or time", () => {
    const earlyDate = evaluateCheckoutSchedule({
      scheduledCheckOutDate: "2026-12-16",
      hotelCheckOutTime: "11:00",
      today: "2026-12-14",
      nowTime24: "11:59",
    });
    expect(earlyDate.allowed).toBe(false);
    expect(earlyDate.canOverride).toBe(true);
    expect(earlyDate.kind).toBe("early");
    expect(earlyDate.message).toContain("Are you sure you want to checkout?");

    const earlyTime = evaluateCheckoutSchedule({
      scheduledCheckOutDate: "2026-12-14",
      hotelCheckOutTime: "11:00",
      today: "2026-12-14",
      nowTime24: "09:30",
    });
    expect(earlyTime.allowed).toBe(false);
    expect(earlyTime.canOverride).toBe(true);
    expect(earlyTime.kind).toBe("early_time");
  });

  it("permits checkout at or after scheduled date and time", () => {
    const exactMatch = evaluateCheckoutSchedule({
      scheduledCheckOutDate: "2026-12-14",
      hotelCheckOutTime: "11:00",
      today: "2026-12-14",
      nowTime24: "11:00",
    });
    expect(exactMatch).toEqual({
      allowed: true,
      canOverride: true,
      kind: "match",
      message: null,
    });
  });
});
