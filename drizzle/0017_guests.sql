CREATE TABLE IF NOT EXISTS "guests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "hotel_id" uuid REFERENCES "public"."hotels"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  "guest_code" text NOT NULL UNIQUE,
  "full_name" text NOT NULL,
  "phone" text NOT NULL,
  "email" text NOT NULL,
  "segment" text NOT NULL DEFAULT 'regular',
  "id_proof_type" text NOT NULL DEFAULT 'aadhaar',
  "id_number" text,
  "kyc_verified" boolean NOT NULL DEFAULT false,
  "city" text,
  "preferred_category" text,
  "status" text NOT NULL DEFAULT 'active',
  "created_by" text REFERENCES "public"."user"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "guests_segment_valid" CHECK ("segment" IN ('vip', 'corporate', 'repeat', 'regular')),
  CONSTRAINT "guests_id_proof_valid" CHECK ("id_proof_type" IN ('aadhaar', 'passport', 'dl')),
  CONSTRAINT "guests_status_valid" CHECK ("status" IN ('active', 'disabled'))
);

CREATE INDEX IF NOT EXISTS "guests_status_segment_idx"
  ON "public"."guests" ("status", "segment");

CREATE INDEX IF NOT EXISTS "guests_phone_idx"
  ON "public"."guests" ("phone");

CREATE INDEX IF NOT EXISTS "guests_email_idx"
  ON "public"."guests" ("email");
