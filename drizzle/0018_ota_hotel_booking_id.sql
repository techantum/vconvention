ALTER TABLE "ota_reservations"
  ADD COLUMN IF NOT EXISTS "hotel_booking_id" text;
--> statement-breakpoint
UPDATE "ota_reservations" AS r
SET "hotel_booking_id" = COALESCE(
  (SELECT a."reservation_code" FROM "room_allocations" AS a WHERE a."id" = r."allocation_id"),
  CONCAT(
    UPPER(REGEXP_REPLACE(COALESCE((SELECT h."code" FROM "hotels" AS h WHERE h."id" = r."hotel_id"), 'HTL'), '[^A-Za-z0-9]', '', 'g')),
    '-',
    UPPER(RIGHT(REGEXP_REPLACE(r."external_booking_id", '[^A-Za-z0-9]', '', 'g'), 6))
  )
)
WHERE r."hotel_booking_id" IS NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "ota_reservations_hotel_booking_id_unique"
  ON "ota_reservations" ("hotel_id", "hotel_booking_id")
  WHERE "hotel_booking_id" IS NOT NULL;
