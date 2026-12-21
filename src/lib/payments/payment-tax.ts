export const PAYMENT_CATEGORIES = ["online", "offline"] as const;
export type PaymentCategory = (typeof PAYMENT_CATEGORIES)[number];

export const PAYMENT_CATEGORY_LABELS: Record<PaymentCategory, string> = {
  online: "Online",
  offline: "Offline",
};

export const INVOICE_DOCUMENT_TYPES = ["tax_invoice", "bill_of_supply"] as const;
export type InvoiceDocumentType = (typeof INVOICE_DOCUMENT_TYPES)[number];

export function normalizePaymentCategory(value: string | null | undefined): PaymentCategory {
  return value === "offline" ? "offline" : "online";
}

export function formatPaymentCategoryLabel(value: string | null | undefined): string {
  return normalizePaymentCategory(value) === "offline" ? "Offline" : "Online";
}

export function roundCurrency2(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100) / 100;
}

export function isGstLockedForCategory(_category: PaymentCategory): boolean {
  void _category;
  return false;
}

export function resolveEffectiveGstFlag(
  _paymentCategory: PaymentCategory,
  requestedGstApplicable: boolean,
): boolean {
  void _paymentCategory;
  return Boolean(requestedGstApplicable);
}

export type TaxCalculationInput = {
  taxableAmount: number;
  paymentCategory: PaymentCategory;
  gstApplicable: boolean;
  configuredGstRate: number;
  exemptionReason?: string | null;
};

export type TaxCalculationResult = {
  paymentCategory: PaymentCategory;
  gstApplicable: boolean;
  gstRate: number;
  gstAmount: number;
  totalPayable: number;
  taxExemptionReason: string | null;
  documentType: InvoiceDocumentType;
};

export function calculatePaymentTax(input: TaxCalculationInput): TaxCalculationResult {
  const safeBase = Math.max(0, roundCurrency2(input.taxableAmount));
  const safeRate = Math.max(0, Math.min(100, Number(input.configuredGstRate) || 0));
  const effectiveGstApplicable = resolveEffectiveGstFlag(
    input.paymentCategory,
    input.gstApplicable,
  );

  if (!effectiveGstApplicable) {
    const trimmedReason = input.exemptionReason?.trim() ?? "";
    return {
      paymentCategory: input.paymentCategory,
      gstApplicable: false,
      gstRate: 0,
      gstAmount: 0,
      totalPayable: safeBase,
      taxExemptionReason: trimmedReason || null,
      documentType: "bill_of_supply",
    };
  }

  const gstAmount = roundCurrency2(safeBase * (safeRate / 100));
  return {
    paymentCategory: input.paymentCategory,
    gstApplicable: true,
    gstRate: safeRate,
    gstAmount,
    totalPayable: roundCurrency2(safeBase + gstAmount),
    taxExemptionReason: null,
    documentType: "tax_invoice",
  };
}
