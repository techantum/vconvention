export const EDC_PAYMENT_METHODS = ["debit_card", "credit_card", "card", "upi"] as const;
export type EdcPaymentMethod = (typeof EDC_PAYMENT_METHODS)[number];

export const EDC_PAYMENT_FLOWS = ["terminal", "remote"] as const;
export type EdcPaymentFlow = (typeof EDC_PAYMENT_FLOWS)[number];

export const EDC_PAYMENT_STATUSES = [
  "pending",
  "succeeded",
  "failed",
  "cancelled",
  "refunded",
] as const;
export type EdcPaymentStatus = (typeof EDC_PAYMENT_STATUSES)[number];

export type EdcProviderCapabilities = {
  supports: Readonly<Partial<Record<EdcPaymentMethod, readonly EdcPaymentFlow[]>>>;
};

export function isEdcPaymentSupported(
  capabilities: EdcProviderCapabilities,
  method: EdcPaymentMethod,
  flow: EdcPaymentFlow,
) {
  return capabilities.supports[method]?.includes(flow) ?? false;
}

export type EdcPaymentRequest = {
  paymentId: string;
  hotelId: string;
  reservationId?: string;
  invoiceId?: string;
  amountMinorUnits: number;
  currency: "INR";
  method: EdcPaymentMethod;
  flow: EdcPaymentFlow;
  idempotencyKey: string;
};

export type EdcPaymentResult = {
  providerPaymentId: string;
  status: EdcPaymentStatus;
  providerReference?: string;
  retrievalReferenceNumber?: string;
  customerAction?:
    { type: "redirect"; url: string } | { type: "upi_qr"; payload: string; expiresAt?: string };
};

export interface EdcPaymentAdapter {
  readonly providerName: string;
  readonly capabilities: EdcProviderCapabilities;
  initiatePayment(request: EdcPaymentRequest): Promise<EdcPaymentResult>;
  getPaymentStatus(providerPaymentId: string): Promise<EdcPaymentResult>;
  refundPayment(input: {
    providerPaymentId: string;
    amountMinorUnits: number;
    idempotencyKey: string;
  }): Promise<EdcPaymentResult>;
}
