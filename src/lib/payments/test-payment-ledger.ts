import { randomUUID } from "node:crypto";
import type {
  EdcPaymentFlow,
  EdcPaymentMethod,
  EdcPaymentStatus,
} from "@/lib/payments/edc-adapter";
import { AppError } from "@/lib/utils/api";

export type TestPaymentInput = {
  hotelId: string;
  bookingReference?: string;
  paymentType: "payment" | "edc";
  amountMinorUnits: number;
  currency: "INR";
  method: EdcPaymentMethod;
  flow: EdcPaymentFlow;
  paymentReference?: string;
  receivedBy?: string;
  notes?: string;
  idempotencyKey: string;
  outcome: Exclude<EdcPaymentStatus, "refunded">;
};

export type TestPayment = {
  paymentId: string;
  providerPaymentId: string;
  provider: "mock-payment" | "mock-edc";
  hotelId: string;
  bookingReference?: string;
  paymentType: TestPaymentInput["paymentType"];
  amountMinorUnits: number;
  refundedMinorUnits: number;
  currency: "INR";
  method: EdcPaymentMethod;
  flow: EdcPaymentFlow;
  paymentReference?: string;
  receivedBy?: string;
  notes?: string;
  status: EdcPaymentStatus;
  providerReference: string;
  retrievalReferenceNumber?: string;
  simulated: true;
  createdAt: string;
  updatedAt: string;
};

type PaymentRecord = TestPayment & {
  ownerId: string;
  idempotencyKey: string;
  requestedOutcome: TestPaymentInput["outcome"];
};

type RefundRecord = {
  paymentId: string;
  amountMinorUnits: number;
};

function idempotencyMapKey(ownerId: string, key: string) {
  return JSON.stringify([ownerId, key]);
}

function matchesInput(payment: PaymentRecord, ownerId: string, input: TestPaymentInput) {
  return (
    payment.ownerId === ownerId &&
    payment.hotelId === input.hotelId &&
    payment.bookingReference === input.bookingReference &&
    payment.paymentType === input.paymentType &&
    payment.amountMinorUnits === input.amountMinorUnits &&
    payment.currency === input.currency &&
    payment.method === input.method &&
    payment.flow === input.flow &&
    payment.paymentReference === input.paymentReference &&
    payment.receivedBy === input.receivedBy &&
    payment.notes === input.notes &&
    payment.requestedOutcome === input.outcome
  );
}

function publicPayment(payment: PaymentRecord): TestPayment {
  return {
    paymentId: payment.paymentId,
    providerPaymentId: payment.providerPaymentId,
    provider: payment.provider,
    hotelId: payment.hotelId,
    bookingReference: payment.bookingReference,
    paymentType: payment.paymentType,
    amountMinorUnits: payment.amountMinorUnits,
    refundedMinorUnits: payment.refundedMinorUnits,
    currency: payment.currency,
    method: payment.method,
    flow: payment.flow,
    paymentReference: payment.paymentReference,
    receivedBy: payment.receivedBy,
    notes: payment.notes,
    status: payment.status,
    providerReference: payment.providerReference,
    retrievalReferenceNumber: payment.retrievalReferenceNumber,
    simulated: payment.simulated,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
  };
}

export class TestPaymentLedger {
  private readonly payments = new Map<string, PaymentRecord>();
  private readonly paymentIdempotency = new Map<string, string>();
  private readonly refundIdempotency = new Map<string, RefundRecord>();

  create(ownerId: string, input: TestPaymentInput): TestPayment {
    const key = idempotencyMapKey(ownerId, input.idempotencyKey);
    const existingId = this.paymentIdempotency.get(key);
    if (existingId) {
      const existing = this.payments.get(existingId);
      if (existing && matchesInput(existing, ownerId, input)) return publicPayment(existing);
      throw new AppError(
        409,
        "IDEMPOTENCY_CONFLICT",
        "This idempotency key was already used with a different payment request.",
      );
    }

    const paymentId = randomUUID();
    const now = new Date().toISOString();
    const payment: PaymentRecord = {
      ownerId,
      idempotencyKey: input.idempotencyKey,
      requestedOutcome: input.outcome,
      paymentId,
      providerPaymentId: `mock_${paymentId}`,
      provider: input.paymentType === "edc" ? "mock-edc" : "mock-payment",
      hotelId: input.hotelId,
      bookingReference: input.bookingReference,
      paymentType: input.paymentType,
      amountMinorUnits: input.amountMinorUnits,
      refundedMinorUnits: 0,
      currency: input.currency,
      method: input.method,
      flow: input.flow,
      paymentReference: input.paymentReference,
      receivedBy: input.receivedBy,
      notes: input.notes,
      status: input.outcome,
      providerReference: `TEST-${paymentId.slice(0, 8).toUpperCase()}`,
      ...(input.paymentType === "edc"
        ? { retrievalReferenceNumber: `TEST-${paymentId.slice(9, 17).toUpperCase()}` }
        : {}),
      simulated: true,
      createdAt: now,
      updatedAt: now,
    };

    this.payments.set(paymentId, payment);
    this.paymentIdempotency.set(key, paymentId);
    return publicPayment(payment);
  }

  get(ownerId: string, paymentId: string): TestPayment {
    const payment = this.payments.get(paymentId);
    if (!payment || payment.ownerId !== ownerId) {
      throw new AppError(404, "PAYMENT_NOT_FOUND", "Test payment was not found.");
    }
    return publicPayment(payment);
  }

  refund(
    ownerId: string,
    paymentId: string,
    amountMinorUnits: number,
    idempotencyKey: string,
  ): TestPayment {
    if (!Number.isSafeInteger(amountMinorUnits) || amountMinorUnits <= 0) {
      throw new AppError(400, "INVALID_REFUND_AMOUNT", "Refund amount must be a positive integer.");
    }

    const key = idempotencyMapKey(ownerId, idempotencyKey);
    const previousRefund = this.refundIdempotency.get(key);
    if (previousRefund) {
      if (
        previousRefund.paymentId !== paymentId ||
        previousRefund.amountMinorUnits !== amountMinorUnits
      ) {
        throw new AppError(
          409,
          "IDEMPOTENCY_CONFLICT",
          "This idempotency key was already used with a different refund request.",
        );
      }
      return this.get(ownerId, paymentId);
    }

    const payment = this.payments.get(paymentId);
    if (!payment || payment.ownerId !== ownerId) {
      throw new AppError(404, "PAYMENT_NOT_FOUND", "Test payment was not found.");
    }
    if (payment.status !== "succeeded") {
      throw new AppError(
        409,
        "PAYMENT_NOT_REFUNDABLE",
        "Only successful test payments can be refunded.",
      );
    }

    const refundableAmount = payment.amountMinorUnits - payment.refundedMinorUnits;
    if (amountMinorUnits > refundableAmount) {
      throw new AppError(400, "INVALID_REFUND_AMOUNT", "Refund exceeds the remaining amount.");
    }

    payment.refundedMinorUnits += amountMinorUnits;
    payment.status =
      payment.refundedMinorUnits === payment.amountMinorUnits ? "refunded" : "succeeded";
    payment.updatedAt = new Date().toISOString();
    this.refundIdempotency.set(key, { paymentId, amountMinorUnits });
    return publicPayment(payment);
  }
}

export const testPaymentLedger = new TestPaymentLedger();
