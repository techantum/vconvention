import { describe, expect, it } from "vitest";
import {
  calculatePaymentTax,
  isGstLockedForCategory,
  normalizePaymentCategory,
  resolveEffectiveGstFlag,
} from "./payment-tax";

describe("payment-tax helpers", () => {
  it("normalizes unknown categories to online", () => {
    expect(normalizePaymentCategory(undefined)).toBe("online");
    expect(normalizePaymentCategory("online")).toBe("online");
    expect(normalizePaymentCategory("offline")).toBe("offline");
    expect(normalizePaymentCategory("other")).toBe("online");
  });

  it("allows toggling GST off for online category as well as offline", () => {
    expect(isGstLockedForCategory("online")).toBe(false);
    expect(resolveEffectiveGstFlag("online", false)).toBe(false);
    const result = calculatePaymentTax({
      taxableAmount: 1000,
      paymentCategory: "online",
      gstApplicable: false,
      configuredGstRate: 12,
    });
    expect(result.gstApplicable).toBe(false);
    expect(result.gstRate).toBe(0);
    expect(result.gstAmount).toBe(0);
    expect(result.totalPayable).toBe(1000);
    expect(result.taxExemptionReason).toBeNull();
    expect(result.documentType).toBe("bill_of_supply");
  });

  it("allows offline category with GST enabled by default", () => {
    expect(isGstLockedForCategory("offline")).toBe(false);
    const result = calculatePaymentTax({
      taxableAmount: 2500,
      paymentCategory: "offline",
      gstApplicable: true,
      configuredGstRate: 18,
    });
    expect(result.gstApplicable).toBe(true);
    expect(result.gstAmount).toBe(450);
    expect(result.totalPayable).toBe(2950);
    expect(result.documentType).toBe("tax_invoice");
  });

  it("allows offline GST turned off without an exemption reason", () => {
    const result = calculatePaymentTax({
      taxableAmount: 2500,
      paymentCategory: "offline",
      gstApplicable: false,
      configuredGstRate: 12,
      exemptionReason: "   ",
    });
    expect(result.gstApplicable).toBe(false);
    expect(result.gstRate).toBe(0);
    expect(result.gstAmount).toBe(0);
    expect(result.totalPayable).toBe(2500);
    expect(result.taxExemptionReason).toBeNull();
    expect(result.documentType).toBe("bill_of_supply");
  });

  it("returns zero GST and bill_of_supply when offline GST is exempt with reason", () => {
    const result = calculatePaymentTax({
      taxableAmount: 900,
      paymentCategory: "offline",
      gstApplicable: false,
      configuredGstRate: 12,
      exemptionReason: "Below GST threshold",
    });
    expect(result.gstApplicable).toBe(false);
    expect(result.gstRate).toBe(0);
    expect(result.gstAmount).toBe(0);
    expect(result.totalPayable).toBe(900);
    expect(result.taxExemptionReason).toBe("Below GST threshold");
    expect(result.documentType).toBe("bill_of_supply");
  });
});
