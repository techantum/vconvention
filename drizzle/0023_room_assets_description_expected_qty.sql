ALTER TABLE "room_assets_amenities" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "room_assets_amenities" ADD COLUMN IF NOT EXISTS "expected_quantity" integer NOT NULL DEFAULT 1;
