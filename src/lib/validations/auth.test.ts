import { describe, expect, it } from "vitest";
import { loginSchema } from "@/lib/validations/auth";

describe("login validation", () => {
  it("normalizes email casing and surrounding whitespace", () => {
    expect(
      loginSchema.parse({ email: "  User@Example.com  ", password: "Password1!" }).email,
    ).toBe("user@example.com");
  });
});
