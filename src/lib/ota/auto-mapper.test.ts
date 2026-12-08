import { describe, expect, it } from "vitest";
import {
  matchRatePlanForCategory,
  matchRoomCategoryByName,
  type LocalCategoryCandidate,
  type LocalRatePlanCandidate,
} from "@/lib/ota/auto-mapper";

const CATEGORIES: LocalCategoryCandidate[] = [
  { id: "cat-1", name: "Vididhillu", code: "VID" },
  { id: "cat-2", name: "Deluxe", code: "DLX" },
  { id: "cat-3", name: "Suite", code: "STE" },
  { id: "cat-4", name: "Standard", code: "STD" },
];

const RATE_PLANS: LocalRatePlanCandidate[] = [
  { id: "rp-1", roomCategoryId: "cat-2", planName: "Standard Room Only", defaultMealPlan: "ep" },
  { id: "rp-2", roomCategoryId: "cat-2", planName: "Breakfast Included", defaultMealPlan: "cp" },
  { id: "rp-3", roomCategoryId: "cat-2", planName: "Half Board Dinner", defaultMealPlan: "map" },
];

describe("OTA auto-mapper fuzzy matching", () => {
  it("matches exact category names and codes", () => {
    expect(matchRoomCategoryByName("Vididhillu", CATEGORIES)?.category.id).toBe("cat-1");
    expect(matchRoomCategoryByName("DLX", CATEGORIES)?.category.id).toBe("cat-2");
    expect(matchRoomCategoryByName("Vididhillu", CATEGORIES)?.confidence).toBe("exact");
  });

  it("matches substring OTA room type titles", () => {
    const match = matchRoomCategoryByName("Executive Pool Suite", CATEGORIES);
    expect(match?.category.id).toBe("cat-3");
    expect(match?.confidence).toBe("substring");

    const deluxe = matchRoomCategoryByName("Deluxe King City View", CATEGORIES);
    expect(deluxe?.category.id).toBe("cat-2");
  });

  it("returns null for unrelated external room names", () => {
    expect(matchRoomCategoryByName("Presidential Penthouse Villa", CATEGORIES)).toBeNull();
    expect(matchRoomCategoryByName("", CATEGORIES)).toBeNull();
  });

  it("matches local rate plans by meal plan hints (CP / EP / MAP)", () => {
    expect(matchRatePlanForCategory("cat-2", "BAR • Breakfast Included", RATE_PLANS)?.id).toBe(
      "rp-2",
    );
    expect(matchRatePlanForCategory("cat-2", "BAR • Room Only (EP)", RATE_PLANS)?.id).toBe("rp-1");
    expect(matchRatePlanForCategory("cat-2", "Half Board Special", RATE_PLANS)?.id).toBe("rp-3");
  });
});
