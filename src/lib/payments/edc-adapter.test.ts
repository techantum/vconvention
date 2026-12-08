import { describe, expect, it } from "vitest";
import { isEdcPaymentSupported, type EdcProviderCapabilities } from "./edc-adapter";

describe("isEdcPaymentSupported", () => {
  const terminalOnlyCapabilities: EdcProviderCapabilities = {
    supports: {
      card: ["terminal"],
      upi: ["terminal"],
    },
  };

  it("does not assume a terminal-only provider can handle remote payments", () => {
    expect(isEdcPaymentSupported(terminalOnlyCapabilities, "card", "remote")).toBe(false);
    expect(isEdcPaymentSupported(terminalOnlyCapabilities, "upi", "remote")).toBe(false);
  });

  it("allows only payment flows explicitly advertised by the provider", () => {
    expect(isEdcPaymentSupported(terminalOnlyCapabilities, "card", "terminal")).toBe(true);

    const remoteCapableCapabilities: EdcProviderCapabilities = {
      supports: {
        card: ["terminal", "remote"],
        upi: ["terminal"],
      },
    };

    expect(isEdcPaymentSupported(remoteCapableCapabilities, "card", "remote")).toBe(true);
    expect(isEdcPaymentSupported(remoteCapableCapabilities, "upi", "remote")).toBe(false);
  });
});
