CREATE TABLE IF NOT EXISTS "room_assets_amenities" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "item_type_id" uuid REFERENCES "dropdown_options"("id") ON DELETE SET NULL,
  "item_type_label" text NOT NULL,
  "kind" text DEFAULT 'Amenity' NOT NULL,
  "name" text NOT NULL,
  "sku_prefix" text,
  "replacement_cost" integer,
  "room_categories" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "room_assets_amenities"
  ADD COLUMN IF NOT EXISTS "item_type_id" uuid REFERENCES "dropdown_options"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "item_type_label" text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "sku_prefix" text,
  ADD COLUMN IF NOT EXISTS "replacement_cost" integer,
  ADD COLUMN IF NOT EXISTS "room_categories" jsonb DEFAULT '[]'::jsonb NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'room_assets_amenities'
      AND column_name = 'hotel_id'
      AND is_nullable = 'NO'
  ) THEN
    ALTER TABLE "room_assets_amenities" ALTER COLUMN "hotel_id" DROP NOT NULL;
  END IF;
END $$;

ALTER TABLE "room_assets_amenities"
  ALTER COLUMN "kind" SET DEFAULT 'Amenity';

CREATE INDEX IF NOT EXISTS "room_assets_amenities_kind_active_idx"
  ON "room_assets_amenities" ("kind", "is_active");

CREATE INDEX IF NOT EXISTS "room_assets_amenities_hotel_idx"
  ON "room_assets_amenities" ("hotel_id");
