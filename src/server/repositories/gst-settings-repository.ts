import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { gstInvoiceSettings } from "@/lib/db/domain-schema";

export const GST_SETTINGS_ROW_ID = "default";

let tableEnsured = false;

async function ensureGstSettingsTable() {
  if (tableEnsured) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "gst_invoice_settings" (
      "id" text PRIMARY KEY DEFAULT 'default' NOT NULL,
      "property_gstin" text DEFAULT '29AABCT1332L1ZW' NOT NULL,
      "accommodation_hsn_code" text DEFAULT '996311' NOT NULL,
      "gst_tax_percentage" numeric(5, 2) DEFAULT '12.00' NOT NULL,
      "invoice_prefix" text DEFAULT 'INV-VC-' NOT NULL,
      "next_sequence_number" text DEFAULT '0892' NOT NULL,
      "reset_sequence" text DEFAULT 'Never' NOT NULL,
      "default_footer" text DEFAULT 'Thank you for staying at V Convention.' NOT NULL,
      "terms_and_conditions" text DEFAULT 'Check-out time is 11:00 AM. Late check-out is subject to availability and additional charges.
All disputes are subject to local jurisdiction.
Please retain this invoice for your records.' NOT NULL,
      "payment_terms" text DEFAULT 'Due on receipt' NOT NULL,
      "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL
    )
  `);
  await db.execute(sql`
    ALTER TABLE "gst_invoice_settings"
    ADD COLUMN IF NOT EXISTS "terms_and_conditions" text DEFAULT 'Check-out time is 11:00 AM. Late check-out is subject to availability and additional charges.
All disputes are subject to local jurisdiction.
Please retain this invoice for your records.' NOT NULL
  `);
  tableEnsured = true;
}

export async function findGstInvoiceSettings() {
  await ensureGstSettingsTable();
  const [row] = await db
    .select()
    .from(gstInvoiceSettings)
    .where(eq(gstInvoiceSettings.id, GST_SETTINGS_ROW_ID))
    .limit(1);
  return row ?? null;
}

export async function ensureGstInvoiceSettings() {
  const existing = await findGstInvoiceSettings();
  if (existing) return existing;

  const [created] = await db
    .insert(gstInvoiceSettings)
    .values({ id: GST_SETTINGS_ROW_ID })
    .onConflictDoNothing({ target: gstInvoiceSettings.id })
    .returning();

  if (created) return created;
  const again = await findGstInvoiceSettings();
  if (!again) throw new Error("Failed to initialise GST & Invoice settings.");
  return again;
}

export async function updateGstInvoiceSettings(
  values: Partial<typeof gstInvoiceSettings.$inferInsert>,
) {
  await ensureGstInvoiceSettings();
  const [row] = await db
    .update(gstInvoiceSettings)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(gstInvoiceSettings.id, GST_SETTINGS_ROW_ID))
    .returning();
  return row ?? null;
}
