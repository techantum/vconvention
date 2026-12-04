CREATE TABLE IF NOT EXISTS "room_categories" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "hotel_id" uuid NOT NULL REFERENCES "public"."hotels"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  "name" text NOT NULL,
  "code" text NOT NULL,
  "room_area_sqft" integer NOT NULL,
  "bedding_configuration" text NOT NULL,
  "base_rate" numeric(12, 2) NOT NULL,
  "max_adults" integer NOT NULL,
  "max_children" integer NOT NULL DEFAULT 0,
  "total_rooms" integer NOT NULL DEFAULT 0,
  "amenities_count" integer NOT NULL DEFAULT 0,
  "status" "public"."hotel_status" NOT NULL DEFAULT 'active',
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "room_categories_area_positive" CHECK ("room_area_sqft" > 0),
  CONSTRAINT "room_categories_rate_positive" CHECK ("base_rate" > 0),
  CONSTRAINT "room_categories_adults_min" CHECK ("max_adults" >= 1),
  CONSTRAINT "room_categories_children_non_negative" CHECK ("max_children" >= 0)
);

CREATE INDEX IF NOT EXISTS "room_categories_hotel_status_idx"
  ON "public"."room_categories" ("hotel_id", "status");

CREATE UNIQUE INDEX IF NOT EXISTS "room_categories_hotel_code_unique"
  ON "public"."room_categories" ("hotel_id", lower("code"));

INSERT INTO "room_categories" (
  "hotel_id", "name", "code", "room_area_sqft", "bedding_configuration",
  "base_rate", "max_adults", "max_children", "total_rooms", "amenities_count", "status"
)
SELECT
  h."id", v."name", v."code", v."room_area_sqft", v."bedding_configuration",
  v."base_rate", v."max_adults", v."max_children", v."total_rooms", v."amenities_count", 'active'::"public"."hotel_status"
FROM "public"."hotels" h
CROSS JOIN (
  VALUES
    ('Suite', 'CAT-STE', 520, 'King Bed + Living Lounge', 9500.00, 3, 2, 18, 12),
    ('Deluxe', 'CAT-DLX', 340, 'Queen / Twin Bed', 6000.00, 2, 2, 42, 9),
    ('Standard', 'CAT-STD', 260, 'Double Bed', 3800.00, 2, 1, 44, 7),
    ('Vididhillu', 'CAT-VID', 440, 'Heritage Courtyard & King Bed', 7900.00, 3, 1, 16, 10)
) AS v("name", "code", "room_area_sqft", "bedding_configuration", "base_rate", "max_adults", "max_children", "total_rooms", "amenities_count")
WHERE h."code" = 'VCH-DEMO'
  AND NOT EXISTS (
    SELECT 1 FROM "public"."room_categories" rc
    WHERE rc."hotel_id" = h."id" AND lower(rc."code") = lower(v."code")
  );

