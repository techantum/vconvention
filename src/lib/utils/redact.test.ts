import { describe, expect, it } from "vitest";
import { sanitizeErrorMessage, sanitizeMetadata } from "@/lib/utils/redact";

describe("redaction", () => {
  it("removes secrets from audit metadata", () => {
    expect(
      sanitizeMetadata({
        email: "admin@vconvention.local",
        password: "not-stored",
        nested: { token: "abc", action: "bootstrap" },
      }),
    ).toEqual({
      email: "admin@vconvention.local",
      nested: { action: "bootstrap" },
    });
  });

  it("removes database urls from error text", () => {
    expect(sanitizeErrorMessage(new Error("failed postgresql://user:secret@localhost:5432/db"))).toBe(
      "failed [redacted-database-url]",
    );
  });
});
