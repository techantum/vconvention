ALTER TABLE "walk_in_bookings"
  ADD COLUMN IF NOT EXISTS "payment_category" text DEFAULT 'online' NOT NULL,
  ADD COLUMN IF NOT EXISTS "gst_applicable" boolean DEFAULT true NOT NULL,
  ADD COLUMN IF NOT EXISTS "tax_exemption_reason" text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'walk_in_bookings_payment_category_valid'
  ) THEN
    ALTER TABLE "walk_in_bookings"
      ADD CONSTRAINT "walk_in_bookings_payment_category_valid"
      CHECK ("payment_category" IN ('online', 'offline'));
  END IF;
END $$;

ALTER TABLE "payment_transactions"
  ADD COLUMN IF NOT EXISTS "payment_category" text DEFAULT 'online' NOT NULL,
  ADD COLUMN IF NOT EXISTS "gst_applicable" boolean DEFAULT true NOT NULL,
  ADD COLUMN IF NOT EXISTS "gst_rate" numeric(5, 2) DEFAULT '0' NOT NULL,
  ADD COLUMN IF NOT EXISTS "gst_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
  ADD COLUMN IF NOT EXISTS "tax_exemption_reason" text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'payment_transactions_category_valid'
  ) THEN
    ALTER TABLE "payment_transactions"
      ADD CONSTRAINT "payment_transactions_category_valid"
      CHECK ("payment_category" IN ('online', 'offline'));
  END IF;
END $$;

ALTER TABLE "invoices"
  ADD COLUMN IF NOT EXISTS "payment_category" text DEFAULT 'online' NOT NULL,
  ADD COLUMN IF NOT EXISTS "gst_applicable" boolean DEFAULT true NOT NULL,
  ADD COLUMN IF NOT EXISTS "tax_exemption_reason" text DEFAULT '' NOT NULL,
  ADD COLUMN IF NOT EXISTS "document_type" text DEFAULT 'tax_invoice' NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_payment_category_valid'
  ) THEN
    ALTER TABLE "invoices"
      ADD CONSTRAINT "invoices_payment_category_valid"
      CHECK ("payment_category" IN ('online', 'offline'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_document_type_valid'
  ) THEN
    ALTER TABLE "invoices"
      ADD CONSTRAINT "invoices_document_type_valid"
      CHECK ("document_type" IN ('tax_invoice', 'bill_of_supply'));
  END IF;
END $$;
