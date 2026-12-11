import { describe, expect, it } from "vitest";
import { hotelCreateSchema, hotelUpdateSchema } from "./hotels";

describe("hotel logo validation", () => {
  const basePayload = {
    name: "Grand Convention Hotel",
    code: "ORG 01",
    email: "ops@grandhotel.example",
  };

  it("accepts base64 image data URLs longer than 500 characters", () => {
    const largeBase64 = `data:image/png;base64,${"A".repeat(2048)}`;
    const parsed = hotelCreateSchema.parse({
      ...basePayload,
      logoUrl: largeBase64,
    });
    expect(parsed.logoUrl).toBe(largeBase64);
  });

  it("accepts legacy /uploads paths and null/empty values", () => {
    expect(
      hotelUpdateSchema.parse({ logoUrl: "/uploads/hotels/hotel-logo-1.png" }).logoUrl,
    ).toBe("/uploads/hotels/hotel-logo-1.png");
    expect(hotelUpdateSchema.parse({ logoUrl: "" }).logoUrl).toBeNull();
    expect(hotelUpdateSchema.parse({ logoUrl: null }).logoUrl).toBeNull();
  });

  it("rejects non-image or malformed data URLs", () => {
    expect(() =>
      hotelUpdateSchema.parse({ logoUrl: "data:text/html;base64,PHNjcmlwdD4=" }),
    ).toThrow();
    expect(() =>
      hotelUpdateSchema.parse({ logoUrl: "javascript:alert(1)" }),
    ).toThrow();
  });
});
