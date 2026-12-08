ALTER TABLE "public"."room_allocations"
  ADD COLUMN IF NOT EXISTS "actual_check_in_at" timestamp with time zone;

ALTER TABLE "public"."walk_in_bookings"
  ADD COLUMN IF NOT EXISTS "actual_check_in_at" timestamp with time zone;
