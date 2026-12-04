import { describe, expect, it } from "vitest";
import { countSubcategoryViewPermissions } from "@/lib/permissions/catalog";

describe("countSubcategoryViewPermissions", () => {
  it("counts only selected view permissions for visible subcategories", () => {
    expect(
      countSubcategoryViewPermissions([
        "hotels.view",
        "all_reservations.view",
        "audit_logs.view",
        "all_reservations.update",
        "rooms.view",
        "room_operations_audits.view",
      ]),
    ).toBe(3);
  });
});
