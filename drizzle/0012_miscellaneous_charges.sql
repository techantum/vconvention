CREATE TABLE IF NOT EXISTS "miscellaneous_charges" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "charge_code" text NOT NULL,
  "hotel_id" uuid NOT NULL REFERENCES "hotels"("id") ON DELETE CASCADE,
  "room_id" uuid REFERENCES "rooms"("id") ON DELETE SET NULL,
  "room_number" text NOT NULL,
  "booking_ref" text,
  "guest_name" text,
  "inspection_item_id" uuid REFERENCES "room_inspection_verification_items"("id") ON DELETE SET NULL,
  "charge_category" text NOT NULL,
  "description" text NOT NULL,
  "quantity" integer DEFAULT 1 NOT NULL,
  "unit_rate" integer DEFAULT 0 NOT NULL,
  "gst_rate" integer DEFAULT 18 NOT NULL,
  "amount" integer DEFAULT 0 NOT NULL,
  "folio_status" text DEFAULT 'Unpaid' NOT NULL,
  "created_by" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "miscellaneous_charges_hotel_status_idx"
  ON "miscellaneous_charges" ("hotel_id", "folio_status");

CREATE INDEX IF NOT EXISTS "miscellaneous_charges_booking_idx"
  ON "miscellaneous_charges" ("booking_ref");
