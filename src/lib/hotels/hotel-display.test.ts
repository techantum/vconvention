import { describe, expect, it } from "vitest";
import { displayHotelName, pickDefaultVConventionHotelId } from "@/lib/hotels/hotel-display";

describe("hotel-display helpers", () => {
  it("normalizes sample hotel label while preserving custom hotel names", () => {
    expect(displayHotelName("VConvention Sample Hotel")).toBe("VConvention");
    expect(displayHotelName("  SJML  ")).toBe("SJML");
    expect(displayHotelName("The Grand Request")).toBe("The Grand Request");
  });

  it("selects exact VConvention hotel by default ahead of other hotels", () => {
    const hotels = [
      { id: "h1", name: "Honey Moon", code: "HM" },
      { id: "h2", name: "VConvention Annex", code: "VCA" },
      { id: "h3", name: "V Convention", code: "VCH" },
      { id: "h4", name: "SJML", code: "SJML" },
    ];
    expect(pickDefaultVConventionHotelId(hotels)).toBe("h3");
  });

  it("falls back cleanly when user only has access to non-VConvention hotels", () => {
    const hotels = [
      { id: "h4", name: "SJML", code: "SJML" },
      { id: "h5", name: "Techantum", code: "TECH" },
    ];
    expect(pickDefaultVConventionHotelId(hotels)).toBe("h4");
    expect(pickDefaultVConventionHotelId([])).toBe("");
  });
});
