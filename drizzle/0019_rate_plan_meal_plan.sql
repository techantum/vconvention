ALTER TABLE "public"."room_rate_plans"
  DROP CONSTRAINT IF EXISTS "room_rate_plans_meal_plan_valid";

ALTER TABLE "public"."room_rate_plans"
  ADD CONSTRAINT "room_rate_plans_meal_plan_valid"
  CHECK (char_length(trim("default_meal_plan")) > 0);
