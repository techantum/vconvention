CREATE TABLE IF NOT EXISTS "room_rate_plans" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "hotel_id" uuid NOT NULL REFERENCES "public"."hotels"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  "room_category_id" uuid NOT NULL REFERENCES "public"."room_categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  "plan_name" text NOT NULL,
  "weekday_rate" numeric(12, 2) NOT NULL,
  "weekend_rate" numeric(12, 2) NOT NULL,
  "corporate_rate" numeric(12, 2) NOT NULL DEFAULT 0,
  "extra_adult_charge" numeric(12, 2) NOT NULL DEFAULT 0,
  "default_meal_plan" text NOT NULL DEFAULT 'cp',
  "effective_from" date NOT NULL,
  "effective_until" date NOT NULL,
  "status" "public"."hotel_status" NOT NULL DEFAULT 'active',
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "room_rate_plans_weekday_positive" CHECK ("weekday_rate" > 0),
  CONSTRAINT "room_rate_plans_weekend_non_negative" CHECK ("weekend_rate" >= 0),
  CONSTRAINT "room_rate_plans_corporate_non_negative" CHECK ("corporate_rate" >= 0),
  CONSTRAINT "room_rate_plans_extra_non_negative" CHECK ("extra_adult_charge" >= 0),
  CONSTRAINT "room_rate_plans_meal_plan_valid" CHECK ("default_meal_plan" IN ('cp', 'ep', 'map')),
  CONSTRAINT "room_rate_plans_dates_valid" CHECK ("effective_until" >= "effective_from")
);

CREATE INDEX IF NOT EXISTS "room_rate_plans_hotel_category_status_idx"
  ON "public"."room_rate_plans" ("hotel_id", "room_category_id", "status", "effective_from", "effective_until");

INSERT INTO "room_rate_plans" (
  "hotel_id", "room_category_id", "plan_name",
  "weekday_rate", "weekend_rate", "corporate_rate", "extra_adult_charge",
  "default_meal_plan", "effective_from", "effective_until", "status"
)
SELECT
  h."id",
  rc."id",
  v."plan_name",
  v."weekday_rate",
  v."weekend_rate",
  v."corporate_rate",
  v."extra_adult_charge",
  v."default_meal_plan",
  DATE '2026-12-01',
  DATE '2026-12-31',
  'active'::"public"."hotel_status"
FROM "public"."hotels" h
INNER JOIN "public"."room_categories" rc ON rc."hotel_id" = h."id"
INNER JOIN (
  VALUES
    ('CAT-STE', 'Standard Rack + Peak Weekend', 9500.00, 11200.00, 8400.00, 1500.00, 'cp'),
    ('CAT-DLX', 'Standard Rack + Peak Weekend', 6000.00, 7200.00, 5400.00, 1200.00, 'cp'),
    ('CAT-STD', 'Standard Rack + Peak Weekend', 3800.00, 4500.00, 3400.00, 900.00, 'cp'),
    ('CAT-VID', 'Standard Rack + Peak Weekend', 7900.00, 9200.00, 7100.00, 1400.00, 'cp')
) AS v("code", "plan_name", "weekday_rate", "weekend_rate", "corporate_rate", "extra_adult_charge", "default_meal_plan")
  ON lower(rc."code") = lower(v."code")
WHERE h."code" = 'VCH-DEMO'
  AND NOT EXISTS (
    SELECT 1 FROM "public"."room_rate_plans" rrp
    WHERE rrp."hotel_id" = h."id" AND rrp."room_category_id" = rc."id"
  );
