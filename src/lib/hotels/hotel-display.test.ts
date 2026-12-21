import { describe, expect, it } from "vitest";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";

describe("hotel-display helpers", () => {
  it("trims hotel names and uses a generic fallback when empty", () => {
    expect(displayHotelName("")).toBe("Hotel");
    expect(displayHotelName(null)).toBe("Hotel");
    expect(displayHotelName("  SJML  ")).toBe("SJML");
    expect(displayHotelName("The Grand Request")).toBe("The Grand Request");
  });

  it("picks the first authorized hotel dynamically without hardcoding a specific hotel name", () => {
    const hotels = [
      { id: "h1", name: "Honey Moon", code: "HM" },
      { id: "h2", name: "SJML", code: "SJML" },
    ];
    expect(pickDefaultVConventionHotelId(hotels)).toBe("h1");
    expect(pickDefaultVConventionHotelId([])).toBe("");
  });
});
