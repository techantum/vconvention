import { describe, expect, it } from "vitest";
import {
  COUNTRY_PHONE_OPTIONS,
  formatPhoneDisplay,
  formatPhoneValue,
  isValidPhoneString,
  parsePhoneString,
  phoneLookupVariants,
  phonesMatch,
  splitPhoneNumber,
  validateNationalMobile,
} from "@/lib/utils/phone";

describe("shared phone and country code helpers", () => {
  it("lists India first and avoids duplicate country code values", () => {
    expect(COUNTRY_PHONE_OPTIONS[0]?.code).toBe("+91");
    const codes = COUNTRY_PHONE_OPTIONS.map((c) => c.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("splits legacy, Indian, and international phone strings cleanly", () => {
    expect(splitPhoneNumber("9876543210")).toEqual({
      countryCode: "+91",
      nationalNumber: "9876543210",
    });
    expect(splitPhoneNumber("+91 98765 43210")).toEqual({
      countryCode: "+91",
      nationalNumber: "9876543210",
    });
    expect(splitPhoneNumber("+14155551234")).toEqual({
      countryCode: "+1",
      nationalNumber: "4155551234",
    });
    expect(splitPhoneNumber("+971501234567")).toEqual({
      countryCode: "+971",
      nationalNumber: "501234567",
    });
    expect(splitPhoneNumber("")).toEqual({
      countryCode: "+91",
      nationalNumber: "",
    });
  });

  it("validates Indian and international mobile numbers accurately", () => {
    expect(validateNationalMobile("+91", "9876543210")).toBeNull();
    expect(validateNationalMobile("+91", "5876543210")).toBe("Enter a valid mobile number");
    expect(validateNationalMobile("+91", "987654321")).toBe("Enter a valid mobile number");
    expect(validateNationalMobile("+1", "4155551234")).toBeNull();
    expect(validateNationalMobile("+65", "81234567")).toBeNull();
    expect(validateNationalMobile("+971", "501234567")).toBeNull();
    expect(validateNationalMobile("+1", "0000000")).toBe("Enter a valid mobile number");
    expect(validateNationalMobile("+91", "", { required: true })).toBe(
      "Mobile number is required.",
    );
  });

  it("parses and validates formatted submission strings", () => {
    expect(formatPhoneValue("+1", "4155551234")).toBe("+14155551234");
    expect(parsePhoneString("+919876543210")?.normalized).toBe("+919876543210");
    expect(isValidPhoneString("9876543210")).toBe(true);
    expect(isValidPhoneString("5876543210")).toBe(false);
    expect(isValidPhoneString("+915876543210")).toBe(false);
    expect(isValidPhoneString("+447911123456")).toBe(true);
    expect(isValidPhoneString("+6581234567")).toBe(true);
  });

  it("produces lookup variants and formats display strings across formats", () => {
    expect(phoneLookupVariants("+919876543210")).toContain("9876543210");
    expect(phoneLookupVariants("9876543210")).toContain("+919876543210");
    expect(phonesMatch("+919876543210", "9876543210")).toBe(true);
    expect(phonesMatch("+14155551234", "+444155551234")).toBe(false);
    expect(formatPhoneDisplay("9876543210")).toBe("+91 98765 43210");
    expect(formatPhoneDisplay("+14155551234")).toBe("+1 4155551234");
  });
});
