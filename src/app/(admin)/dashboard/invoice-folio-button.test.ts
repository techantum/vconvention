import { describe, expect, it } from "vitest";
import { createInvoicePdf, type InvoiceFolioData } from "./invoice-folio-button";

const invoice: InvoiceFolioData = {
  number: "INV-VC-26-0891",
  invoiceDate: "02 Dec 2026",
  guestName: "Srinivas Rao",
  companyName: "-",
  guestAddress: "Not provided",
  guestGstin: "-",
  guestPhoneEmail: "Not provided",
  nationalityId: "Not provided",
  bookingReference: "VC-2026-4112",
  roomType: "Suite",
  guestCount: "Not provided",
  checkIn: "Not provided",
  checkOut: "Not provided",
  totalNights: "2 Nights",
  charges: [
    {
      date: "02 Dec 2026",
      description: "Suite room accommodation",
      sacCode: "996311",
      quantity: "2 Nights",
      rate: "INR 8,500",
      amount: "INR 17,000",
    },
  ],
  subtotal: "INR 17,000",
  corporateDiscount: "INR 0",
  netTaxableValue: "INR 17,000",
  cgst: "INR 1,530",
  sgst: "INR 1,530",
  gstOnFood: "INR 0",
  roundOff: "INR 0",
  grandTotal: "INR 20,060",
  advancePaid: "INR 17,000",
  balanceDue: "INR 3,060",
  amountInWords: "Rupees Twenty Thousand Sixty Only",
  paymentMode: "UPI (Razorpay)",
  paymentAmount: "INR 17,000",
  transactionId: "TXN-884120",
  paymentReference: "UPI-RZP-884120",
  paymentStatus: "Captured",
};

describe("createInvoicePdf", () => {
  it("keeps a sample invoice on a single PDF page", async () => {
    const pdf = await createInvoicePdf(invoice).arrayBuffer();
    const pdfText = new TextDecoder().decode(pdf);
    const pages = pdfText.match(/\/Type\s*\/Page\b/g) ?? [];

    expect(pdfText.startsWith("%PDF-")).toBe(true);
    expect(pages).toHaveLength(1);
  });
});
