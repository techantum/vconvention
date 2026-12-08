import { describe, expect, it } from "vitest";
import { TestPaymentLedger } from "./test-payment-ledger";

const paymentInput = {
  hotelId: "5d4b29f7-9584-482a-8592-3cb449fa11f1",
  paymentType: "edc" as const,
  amountMinorUnits: 12500,
  currency: "INR" as const,
  method: "card" as const,
  flow: "terminal" as const,
  idempotencyKey: "test-payment-001",
  outcome: "succeeded" as const,
};

describe("TestPaymentLedger", () => {
  it("creates simulated EDC payments and replays idempotent requests", () => {
    const ledger = new TestPaymentLedger();
    const request = {
      ...paymentInput,
      bookingReference: "VC-TEST-1001",
      paymentReference: "TEST-RRN-1001",
      receivedBy: "Front desk",
      notes: "Test transaction",
    };
    const first = ledger.create("user-1", request);
    const replay = ledger.create("user-1", request);

    expect(first.paymentId).toBe(replay.paymentId);
    expect(first.provider).toBe("mock-edc");
    expect(first.status).toBe("succeeded");
    expect(first.simulated).toBe(true);
    expect(first.retrievalReferenceNumber).toMatch(/^TEST-/);
    expect(first.bookingReference).toBe(request.bookingReference);
    expect(first.paymentReference).toBe(request.paymentReference);
    expect(first.receivedBy).toBe(request.receivedBy);
    expect(first.notes).toBe(request.notes);
    expect(() => ledger.create("user-1", { ...request, amountMinorUnits: 13000 })).toThrowError(
      "This idempotency key was already used with a different payment request.",
    );
  });

  it("simulates a failed general payment without allowing a refund", () => {
    const ledger = new TestPaymentLedger();
    const payment = ledger.create("user-1", {
      ...paymentInput,
      paymentType: "payment",
      method: "upi",
      flow: "remote",
      idempotencyKey: "test-payment-002",
      outcome: "failed",
    });

    expect(payment.provider).toBe("mock-payment");
    expect(payment.status).toBe("failed");
    expect(() => ledger.refund("user-1", payment.paymentId, 1000, "test-refund-002")).toThrowError(
      "Only successful test payments can be refunded.",
    );
  });

  it("keeps payment records private to their owner", () => {
    const ledger = new TestPaymentLedger();
    const payment = ledger.create("user-1", paymentInput);

    expect(() => ledger.get("user-2", payment.paymentId)).toThrowError(
      "Test payment was not found.",
    );
  });

  it("supports idempotent partial and full refunds without exceeding the amount", () => {
    const ledger = new TestPaymentLedger();
    const payment = ledger.create("user-1", paymentInput);

    const partial = ledger.refund("user-1", payment.paymentId, 5000, "refund-part-001");
    const partialReplay = ledger.refund("user-1", payment.paymentId, 5000, "refund-part-001");
    expect(partial.refundedMinorUnits).toBe(5000);
    expect(partialReplay.refundedMinorUnits).toBe(5000);
    expect(partial.status).toBe("succeeded");
    expect(() =>
      ledger.refund("user-1", payment.paymentId, 7501, "refund-too-large-001"),
    ).toThrowError("Refund exceeds the remaining amount.");

    const full = ledger.refund("user-1", payment.paymentId, 7500, "refund-rest-001");
    expect(full.refundedMinorUnits).toBe(12500);
    expect(full.status).toBe("refunded");
    expect(ledger.create("user-1", paymentInput).status).toBe("refunded");
    expect(() => ledger.refund("user-1", payment.paymentId, 1, "refund-extra-001")).toThrowError(
      "Only successful test payments can be refunded.",
    );
  });
});
