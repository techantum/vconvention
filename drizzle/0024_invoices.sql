-- M12: Persistent Billing Invoices with immutable issued snapshots
CREATE TABLE IF NOT EXISTS "invoices" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "hotel_id" uuid NOT NULL REFERENCES "hotels"("id") ON DELETE CASCADE,
  "walk_in_id" uuid REFERENCES "walk_in_bookings"("id") ON DELETE SET NULL,
  "allocation_id" uuid REFERENCES "room_allocations"("id") ON DELETE SET NULL,
  "invoice_number" text NOT NULL,
  "booking_code" text NOT NULL,
  "status" text NOT NULL DEFAULT 'draft',
  "invoice_date" text NOT NULL,
  "hotel_name" text NOT NULL,
  "hotel_address" text NOT NULL DEFAULT '',
  "hotel_phone" text NOT NULL DEFAULT '',
  "hotel_email" text NOT NULL DEFAULT '',
  "hotel_gstin" text NOT NULL DEFAULT '',
  "sac_code" text NOT NULL DEFAULT '996311',
  "guest_name" text NOT NULL,
  "guest_phone" text NOT NULL DEFAULT '',
  "guest_email" text NOT NULL DEFAULT '',
  "guest_address" text NOT NULL DEFAULT '',
  "guest_gstin" text NOT NULL DEFAULT '',
  "guest_id_proof" text NOT NULL DEFAULT '',
  "room_summary" text NOT NULL DEFAULT '',
  "check_in_date" text NOT NULL DEFAULT '',
  "check_out_date" text NOT NULL DEFAULT '',
  "nights" integer NOT NULL DEFAULT 1,
  "source" text NOT NULL DEFAULT 'walk_in',
  "payment_collection_type" text NOT NULL DEFAULT 'hotel_collected',
  "payment_method" text NOT NULL DEFAULT '',
  "room_charges" numeric(12, 2) NOT NULL DEFAULT '0',
  "extension_charges" numeric(12, 2) NOT NULL DEFAULT '0',
  "misc_charges" numeric(12, 2) NOT NULL DEFAULT '0',
  "discount_amount" numeric(12, 2) NOT NULL DEFAULT '0',
  "subtotal" numeric(12, 2) NOT NULL DEFAULT '0',
  "gst_rate" numeric(5, 2) NOT NULL DEFAULT '0',
  "cgst_amount" numeric(12, 2) NOT NULL DEFAULT '0',
  "sgst_amount" numeric(12, 2) NOT NULL DEFAULT '0',
  "gst_amount" numeric(12, 2) NOT NULL DEFAULT '0',
  "total_amount" numeric(12, 2) NOT NULL DEFAULT '0',
  "paid_amount" numeric(12, 2) NOT NULL DEFAULT '0',
  "balance_due" numeric(12, 2) NOT NULL DEFAULT '0',
  "line_items" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "notes" text NOT NULL DEFAULT '',
  "footer_text" text NOT NULL DEFAULT '',
  "terms_and_conditions" text NOT NULL DEFAULT '',
  "issued_at" timestamp with time zone,
  "issued_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "invoices_status_valid" CHECK ("status" IN ('draft', 'issued', 'void'))
);

CREATE UNIQUE INDEX IF NOT EXISTS "invoices_hotel_number_unique"
  ON "invoices" ("hotel_id", "invoice_number");

CREATE INDEX IF NOT EXISTS "invoices_hotel_status_idx"
  ON "invoices" ("hotel_id", "status", "created_at");

CREATE INDEX IF NOT EXISTS "invoices_booking_code_idx"
  ON "invoices" ("hotel_id", "booking_code");
