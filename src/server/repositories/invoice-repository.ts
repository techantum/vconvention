import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  gstInvoiceSettings,
  invoices,
  type InvoiceLineItemRecord,
} from "@/lib/db/domain-schema";

export type InvoiceRow = typeof invoices.$inferSelect;
export type NewInvoiceRow = typeof invoices.$inferInsert;

export async function listInvoicesForHotels(
  hotelIds: readonly string[] | "all",
): Promise<InvoiceRow[]> {
  if (hotelIds !== "all" && hotelIds.length === 0) {
    return [];
  }

  return db
    .select()
    .from(invoices)
    .where(hotelIds === "all" ? undefined : inArray(invoices.hotelId, [...hotelIds]))
    .orderBy(desc(invoices.createdAt));
}

export async function findInvoiceById(invoiceId: string): Promise<InvoiceRow | null> {
  const [row] = await db
    .select()
    .from(invoices)
    .where(eq(invoices.id, invoiceId))
    .limit(1);
  return row ?? null;
}

export async function findInvoicesByBookingCode(
  hotelId: string,
  bookingCode: string,
): Promise<InvoiceRow[]> {
  return db
    .select()
    .from(invoices)
    .where(and(eq(invoices.hotelId, hotelId), eq(invoices.bookingCode, bookingCode)))
    .orderBy(desc(invoices.createdAt));
}

function incrementSequenceString(raw: string): { current: string; next: string } {
  const trimmed = raw.trim() || "0001";
  const digitsMatch = trimmed.match(/(\d+)$/);
  if (!digitsMatch) {
    return { current: trimmed, next: `${trimmed}1` };
  }
  const numStr = digitsMatch[1];
  const prefix = trimmed.slice(0, trimmed.length - numStr.length);
  const parsed = Number.parseInt(numStr, 10);
  const nextNum = Number.isFinite(parsed) ? parsed + 1 : 1;
  const padded = String(nextNum).padStart(numStr.length, "0");
  return {
    current: trimmed,
    next: `${prefix}${padded}`,
  };
}

export async function createInvoiceWithSequence(
  payload: Omit<NewInvoiceRow, "invoiceNumber"> & { invoiceNumber?: string | null },
): Promise<InvoiceRow> {
  return db.transaction(async (tx) => {
    let invoiceNumber = payload.invoiceNumber?.trim() || "";

    if (!invoiceNumber) {
      const [settings] = await tx
        .select()
        .from(gstInvoiceSettings)
        .where(eq(gstInvoiceSettings.id, "default"))
        .limit(1);

      const prefix = settings?.invoicePrefix?.trim() || "INV-VC-";
      const { current, next } = incrementSequenceString(settings?.nextSequenceNumber ?? "0001");
      invoiceNumber = `${prefix}${current}`;

      if (settings) {
        await tx
          .update(gstInvoiceSettings)
          .set({
            nextSequenceNumber: next,
            updatedAt: new Date(),
          })
          .where(eq(gstInvoiceSettings.id, "default"));
      } else {
        await tx.insert(gstInvoiceSettings).values({
          id: "default",
          invoicePrefix: prefix,
          nextSequenceNumber: next,
        });
      }

      // Ensure uniqueness within hotel if a manual invoice already used this number
      const [collision] = await tx
        .select({ id: invoices.id })
        .from(invoices)
        .where(and(eq(invoices.hotelId, payload.hotelId), eq(invoices.invoiceNumber, invoiceNumber)))
        .limit(1);

      if (collision) {
        invoiceNumber = `${invoiceNumber}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
      }
    }

    const [inserted] = await tx
      .insert(invoices)
      .values({
        ...payload,
        invoiceNumber,
      })
      .returning();

    return inserted;
  });
}

export async function updateInvoiceRecord(
  invoiceId: string,
  updates: Partial<{
    status: string;
    invoiceDate: string;
    guestName: string;
    guestPhone: string;
    guestEmail: string;
    guestAddress: string;
    guestGstin: string;
    guestIdProof: string;
    paymentCategory: string;
    gstApplicable: boolean;
    taxExemptionReason: string;
    documentType: string;
    paymentMethod: string;
    roomCharges: string;
    extensionCharges: string;
    miscCharges: string;
    discountAmount: string;
    subtotal: string;
    gstRate: string;
    cgstAmount: string;
    sgstAmount: string;
    gstAmount: string;
    totalAmount: string;
    paidAmount: string;
    balanceDue: string;
    lineItems: InvoiceLineItemRecord[];
    notes: string;
    footerText: string;
    termsAndConditions: string;
    issuedAt: Date | null;
    issuedBy: string | null;
  }>,
): Promise<InvoiceRow | null> {
  const [updated] = await db
    .update(invoices)
    .set({
      ...updates,
      updatedAt: new Date(),
    })
    .where(eq(invoices.id, invoiceId))
    .returning();

  return updated ?? null;
}
