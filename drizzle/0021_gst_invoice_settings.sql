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
);
