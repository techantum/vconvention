import { describe, expect, it } from "vitest";
import { createUserSlugMap } from "@/lib/users/user-slug";

describe("user slug mapping", () => {
  it("uses a readable name slug when it is unique", () => {
    expect(createUserSlugMap([{ id: "user-1", name: "Jane Doe" }]).get("user-1")).toBe(
      "jane-doe",
    );
  });

  it("disambiguates duplicate names with stable ID suffixes", () => {
    const slugs = createUserSlugMap([
      { id: "a1b2c3-user", name: "Jane Doe" },
      { id: "d4e5f6-user", name: "Jane Doe" },
    ]);

    expect(slugs.get("a1b2c3-user")).toBe("jane-doe-a1b2c3");
    expect(slugs.get("d4e5f6-user")).toBe("jane-doe-d4e5f6");
  });

  it("resolves collisions between a duplicate suffix and another name", () => {
    const slugs = createUserSlugMap([
      { id: "aaaaaa-user", name: "Jane Doe" },
      { id: "bbbbbb-user", name: "Jane Doe" },
      { id: "other-user", name: "Jane Doe-aaaaaa" },
    ]);

    expect(new Set(slugs.values()).size).toBe(3);
  });
});
