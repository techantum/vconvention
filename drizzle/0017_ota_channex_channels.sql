DO $$ BEGIN
  CREATE TYPE "public"."ota_provider" AS ENUM('channex');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."ota_connection_status" AS ENUM('active', 'inactive', 'error', 'connected', 'sync_warning', 'disconnected', 'disabled');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
ALTER TYPE "public"."ota_connection_status" ADD VALUE IF NOT EXISTS 'connected';
--> statement-breakpoint
ALTER TYPE "public"."ota_connection_status" ADD VALUE IF NOT EXISTS 'sync_warning';
--> statement-breakpoint
ALTER TYPE "public"."ota_connection_status" ADD VALUE IF NOT EXISTS 'disconnected';
--> statement-breakpoint
ALTER TYPE "public"."ota_connection_status" ADD VALUE IF NOT EXISTS 'disabled';
--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."ota_mapping_status" AS ENUM('mapped', 'review_rate', 'unmapped', 'disabled');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."ota_reservation_status" AS ENUM('new', 'modified', 'cancelled');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."ota_payment_collection_type" AS ENUM('ota_prepaid', 'pay_at_hotel');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ota_channel_connections" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "hotel_id" uuid NOT NULL REFERENCES "public"."hotels"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  "provider" "public"."ota_provider" NOT NULL DEFAULT 'channex',
  "channel_code" text NOT NULL DEFAULT 'CHX',
  "channel_name" text NOT NULL,
  "external_property_id" text NOT NULL,
  "channex_property_id" text,
  "channex_channel_id" text,
  "encrypted_api_key" text,
  "commission_percent" numeric(5, 2) NOT NULL DEFAULT 15.00,
  "is_sync_enabled" boolean NOT NULL DEFAULT true,
  "status" "public"."ota_connection_status" NOT NULL DEFAULT 'connected',
  "status_message" text,
  "last_synced_at" timestamp with time zone,
  "created_by" text REFERENCES "public"."user"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "public"."ota_channel_connections" ADD COLUMN IF NOT EXISTS "channel_code" text NOT NULL DEFAULT 'CHX';
--> statement-breakpoint
ALTER TABLE "public"."ota_channel_connections" ADD COLUMN IF NOT EXISTS "channex_property_id" text;
--> statement-breakpoint
ALTER TABLE "public"."ota_channel_connections" ADD COLUMN IF NOT EXISTS "channex_channel_id" text;
--> statement-breakpoint
ALTER TABLE "public"."ota_channel_connections" ADD COLUMN IF NOT EXISTS "commission_percent" numeric(5, 2) NOT NULL DEFAULT 15.00;
--> statement-breakpoint
ALTER TABLE "public"."ota_channel_connections" ADD COLUMN IF NOT EXISTS "is_sync_enabled" boolean NOT NULL DEFAULT true;
--> statement-breakpoint
ALTER TABLE "public"."ota_channel_connections" ADD COLUMN IF NOT EXISTS "status_message" text;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "ota_channel_connections_hotel_code_unique"
  ON "public"."ota_channel_connections" ("hotel_id", "channel_code");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ota_channel_connections_hotel_status_idx"
  ON "public"."ota_channel_connections" ("hotel_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ota_channel_connections_channex_prop_idx"
  ON "public"."ota_channel_connections" ("channex_property_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ota_room_rate_mappings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "hotel_id" uuid NOT NULL REFERENCES "public"."hotels"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  "connection_id" uuid NOT NULL REFERENCES "public"."ota_channel_connections"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  "room_category_id" uuid NOT NULL REFERENCES "public"."room_categories"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  "rate_plan_id" uuid REFERENCES "public"."room_rate_plans"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  "external_room_type_id" text NOT NULL,
  "external_room_type_name" text NOT NULL DEFAULT '',
  "external_rate_plan_id" text NOT NULL DEFAULT '',
  "external_rate_plan_name" text NOT NULL DEFAULT '',
  "markup_percent" numeric(6, 2) NOT NULL DEFAULT 0.00,
  "status" "public"."ota_mapping_status" NOT NULL DEFAULT 'mapped',
  "is_active" boolean NOT NULL DEFAULT true,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "public"."ota_room_rate_mappings" ADD COLUMN IF NOT EXISTS "external_room_type_name" text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "public"."ota_room_rate_mappings" ADD COLUMN IF NOT EXISTS "external_rate_plan_name" text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "public"."ota_room_rate_mappings" ADD COLUMN IF NOT EXISTS "markup_percent" numeric(6, 2) NOT NULL DEFAULT 0.00;
--> statement-breakpoint
ALTER TABLE "public"."ota_room_rate_mappings" ADD COLUMN IF NOT EXISTS "status" "public"."ota_mapping_status" NOT NULL DEFAULT 'mapped';
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "ota_room_rate_mappings_conn_cat_rate_unique"
  ON "public"."ota_room_rate_mappings" ("connection_id", "room_category_id", "external_rate_plan_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ota_room_rate_mappings_hotel_conn_idx"
  ON "public"."ota_room_rate_mappings" ("hotel_id", "connection_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ota_room_rate_mappings_ext_room_idx"
  ON "public"."ota_room_rate_mappings" ("external_room_type_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ota_reservations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "hotel_id" uuid NOT NULL REFERENCES "public"."hotels"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  "channel_connection_id" uuid REFERENCES "public"."ota_channel_connections"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  "allocation_id" uuid REFERENCES "public"."room_allocations"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  "provider" text NOT NULL DEFAULT 'channex',
  "channel_name" text NOT NULL,
  "external_booking_id" text NOT NULL,
  "external_revision_id" text NOT NULL,
  "guest_name" text NOT NULL,
  "guest_email" text,
  "guest_phone" text,
  "room_category_id" uuid REFERENCES "public"."room_categories"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  "check_in_date" date NOT NULL,
  "check_out_date" date NOT NULL,
  "adults" integer NOT NULL DEFAULT 1,
  "children" integer NOT NULL DEFAULT 0,
  "currency" text NOT NULL DEFAULT 'INR',
  "gross_amount" numeric(12, 2) NOT NULL DEFAULT 0.00,
  "commission_amount" numeric(12, 2) NOT NULL DEFAULT 0.00,
  "net_amount" numeric(12, 2) NOT NULL DEFAULT 0.00,
  "payment_collection_type" "public"."ota_payment_collection_type" NOT NULL DEFAULT 'ota_prepaid',
  "booking_status" "public"."ota_reservation_status" NOT NULL DEFAULT 'new',
  "raw_payload" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "acknowledged_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "ota_reservations_hotel_provider_booking_unique"
  ON "public"."ota_reservations" ("hotel_id", "provider", "external_booking_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ota_reservations_hotel_dates_idx"
  ON "public"."ota_reservations" ("hotel_id", "check_in_date", "check_out_date");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ota_reservations_status_idx"
  ON "public"."ota_reservations" ("hotel_id", "booking_status");
