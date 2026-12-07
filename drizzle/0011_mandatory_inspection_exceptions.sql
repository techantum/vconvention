ALTER TABLE "room_assets_amenities"
  ADD COLUMN IF NOT EXISTS "is_mandatory" boolean DEFAULT true NOT NULL;

ALTER TABLE "room_inspections_verifications"
  ADD COLUMN IF NOT EXISTS "exception_approved" boolean DEFAULT false NOT NULL,
  ADD COLUMN IF NOT EXISTS "exception_reason" text,
  ADD COLUMN IF NOT EXISTS "exception_approved_by" text;
