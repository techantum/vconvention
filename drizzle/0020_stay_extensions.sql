CREATE TABLE IF NOT EXISTS "stay_extensions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "hotel_id" uuid NOT NULL REFERENCES "public"."hotels"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  "walk_in_booking_id" uuid REFERENCES "public"."walk_in_bookings"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  "allocation_id" uuid REFERENCES "public"."room_allocations"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  "booking_code" text NOT NULL,
  "guest_name" text NOT NULL,
  "category_id" uuid NOT NULL REFERENCES "public"."room_categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  "original_room_id" uuid NOT NULL REFERENCES "public"."rooms"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  "assigned_room_id" uuid NOT NULL REFERENCES "public"."rooms"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  "previous_checkout_date" date NOT NULL,
  "previous_checkout_time" text NOT NULL DEFAULT '11:00',
  "requested_checkout_date" date NOT NULL,
  "requested_checkout_time" text NOT NULL DEFAULT '11:00',
  "extra_nights" integer NOT NULL DEFAULT 1,
  "nightly_rate" numeric(12, 2) NOT NULL DEFAULT 0,
  "additional_tariff" numeric(12, 2) NOT NULL DEFAULT 0,
  "additional_gst" numeric(12, 2) NOT NULL DEFAULT 0,
  "additional_charges" numeric(12, 2) NOT NULL DEFAULT 0,
  "availability_note" text,
  "status" text NOT NULL DEFAULT 'pending',
  "remarks" text,
  "rejection_reason" text,
  "requested_by" text REFERENCES "public"."user"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  "requested_by_name" text,
  "approved_by" text REFERENCES "public"."user"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  "approved_by_name" text,
  "approved_at" timestamp with time zone,
  "rejected_by" text REFERENCES "public"."user"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  "rejected_by_name" text,
  "rejected_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "stay_extensions_status_valid" CHECK ("status" IN ('pending', 'confirmed', 'rejected')),
  CONSTRAINT "stay_extensions_extra_nights_non_negative" CHECK ("extra_nights" >= 0),
  CONSTRAINT "stay_extensions_charges_non_negative" CHECK ("additional_charges" >= 0)
);

CREATE INDEX IF NOT EXISTS "stay_extensions_hotel_created_idx"
  ON "public"."stay_extensions" ("hotel_id", "created_at");

CREATE INDEX IF NOT EXISTS "stay_extensions_status_idx"
  ON "public"."stay_extensions" ("hotel_id", "status");

CREATE INDEX IF NOT EXISTS "stay_extensions_booking_idx"
  ON "public"."stay_extensions" ("hotel_id", "booking_code");
