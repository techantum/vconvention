CREATE TABLE IF NOT EXISTS "walk_in_bookings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "hotel_id" uuid NOT NULL REFERENCES "public"."hotels"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  "room_id" uuid NOT NULL REFERENCES "public"."rooms"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  "category_id" uuid NOT NULL REFERENCES "public"."room_categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  "allocation_id" uuid REFERENCES "public"."room_allocations"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  "booking_code" text NOT NULL UNIQUE,
  "booking_status" "public"."allocation_status" NOT NULL DEFAULT 'checked_in',
  "check_in_date" date NOT NULL,
  "check_out_date" date NOT NULL,
  "adults" integer NOT NULL,
  "children" integer NOT NULL DEFAULT 0,
  "guest_name" text NOT NULL,
  "guest_phone" text NOT NULL,
  "guest_email" text NOT NULL,
  "id_proof_type" text NOT NULL DEFAULT 'aadhaar',
  "special_requests" text,
  "payment_mode" text NOT NULL DEFAULT 'upi',
  "advance_amount" numeric(12, 2) NOT NULL DEFAULT 0,
  "nightly_rate" numeric(12, 2) NOT NULL,
  "room_tariff" numeric(12, 2) NOT NULL,
  "gst_amount" numeric(12, 2) NOT NULL DEFAULT 0,
  "total_payable" numeric(12, 2) NOT NULL,
  "created_by" text REFERENCES "public"."user"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "walk_in_bookings_dates_valid" CHECK ("check_out_date" > "check_in_date"),
  CONSTRAINT "walk_in_bookings_adults_positive" CHECK ("adults" >= 1),
  CONSTRAINT "walk_in_bookings_children_non_negative" CHECK ("children" >= 0),
  CONSTRAINT "walk_in_bookings_id_proof_valid" CHECK ("id_proof_type" IN ('aadhaar', 'passport', 'dl')),
  CONSTRAINT "walk_in_bookings_payment_mode_valid" CHECK ("payment_mode" IN ('upi', 'edc', 'cash', 'later')),
  CONSTRAINT "walk_in_bookings_advance_non_negative" CHECK ("advance_amount" >= 0),
  CONSTRAINT "walk_in_bookings_nightly_positive" CHECK ("nightly_rate" > 0),
  CONSTRAINT "walk_in_bookings_tariff_non_negative" CHECK ("room_tariff" >= 0),
  CONSTRAINT "walk_in_bookings_gst_non_negative" CHECK ("gst_amount" >= 0),
  CONSTRAINT "walk_in_bookings_total_non_negative" CHECK ("total_payable" >= 0)
);

CREATE INDEX IF NOT EXISTS "walk_in_bookings_hotel_created_idx"
  ON "public"."walk_in_bookings" ("hotel_id", "created_at");

CREATE INDEX IF NOT EXISTS "walk_in_bookings_room_dates_idx"
  ON "public"."walk_in_bookings" ("room_id", "check_in_date", "check_out_date");
