import { describe, expect, it } from "vitest";
import { normalizeLegacyPermissionKeys } from "@/lib/permissions/catalog";

describe("permission catalog", () => {
  it("converts hidden legacy room keys to the visible permission modules", () => {
    expect(
      normalizeLegacyPermissionKeys([
        "rooms.view",
        "rooms.update",
        "room_blocks.view",
        "room_blocks.create",
        "ota_sync.view",
      ]),
    ).toEqual(
      new Set([
        "room_inventory.view",
        "room_inventory.update",
        "room_availability.view",
        "room_availability.create",
        "ota_sync.view",
      ]),
    );
  });
});
