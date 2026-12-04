DO $$ BEGIN
  CREATE TYPE "public"."room_status" AS ENUM('available', 'reserved', 'occupied', 'cleaning', 'maintenance');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."room_block_reason" AS ENUM('maintenance', 'renovation', 'vip_hold', 'deep_cleaning', 'operational_hold', 'other');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."room_block_status" AS ENUM('active', 'released', 'expired');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."allocation_source" AS ENUM('walk_in', 'direct', 'ota', 'corporate', 'group');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."allocation_status" AS ENUM('confirmed', 'checked_in', 'checked_out', 'cancelled');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."ota_sync_status" AS ENUM('success', 'failed', 'conflict', 'pending');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."ota_conflict_status" AS ENUM('open', 'resolved', 'ignored');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "room_categories" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "hotel_id" uuid NOT NULL REFERENCES "hotels"("id") ON DELETE cascade,
  "name" text NOT NULL,
  "code" text NOT NULL,
  "room_area_sqft" integer DEFAULT 300 NOT NULL,
  "bedding_configuration" text DEFAULT '1 Queen Bed' NOT NULL,
  "base_rate" numeric(12, 2) DEFAULT '0.00' NOT NULL,
  "max_adults" integer DEFAULT 2 NOT NULL,
  "max_children" integer DEFAULT 1 NOT NULL,
  "total_rooms" integer DEFAULT 0 NOT NULL,
  "amenities_count" integer DEFAULT 0 NOT NULL,
  "status" "hotel_status" DEFAULT 'active' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "room_categories_hotel_code_unique" ON "room_categories" ("hotel_id", "code");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "room_categories_hotel_name_unique" ON "room_categories" ("hotel_id", "name");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "room_categories_hotel_idx" ON "room_categories" ("hotel_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "rooms" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "hotel_id" uuid NOT NULL REFERENCES "hotels"("id") ON DELETE cascade,
  "category_id" uuid NOT NULL REFERENCES "room_categories"("id") ON DELETE restrict,
  "room_number" text NOT NULL,
  "floor" text NOT NULL,
  "location" text,
  "description" text,
  "status" "room_status" DEFAULT 'available' NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "service_manager_id" text REFERENCES "user"("id") ON DELETE set null,
  "amenities_summary" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_by" text REFERENCES "user"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "rooms_hotel_room_number_unique" ON "rooms" ("hotel_id", "room_number");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "rooms_hotel_status_idx" ON "rooms" ("hotel_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "rooms_hotel_category_idx" ON "rooms" ("hotel_id", "category_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "rooms_hotel_floor_idx" ON "rooms" ("hotel_id", "floor");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "room_status_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "hotel_id" uuid NOT NULL REFERENCES "hotels"("id") ON DELETE cascade,
  "room_id" uuid NOT NULL REFERENCES "rooms"("id") ON DELETE cascade,
  "previous_status" "room_status",
  "new_status" "room_status" NOT NULL,
  "changed_by" text REFERENCES "user"("id") ON DELETE set null,
  "reason" text,
  "source" text DEFAULT 'manual' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "room_status_history_room_idx" ON "room_status_history" ("room_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "room_status_history_hotel_idx" ON "room_status_history" ("hotel_id", "created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "room_blocks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "hotel_id" uuid NOT NULL REFERENCES "hotels"("id") ON DELETE cascade,
  "room_id" uuid NOT NULL REFERENCES "rooms"("id") ON DELETE cascade,
  "reason" "room_block_reason" NOT NULL,
  "start_date" date NOT NULL,
  "end_date" date NOT NULL,
  "remarks" text,
  "status" "room_block_status" DEFAULT 'active' NOT NULL,
  "created_by" text REFERENCES "user"("id") ON DELETE set null,
  "released_by" text REFERENCES "user"("id") ON DELETE set null,
  "released_at" timestamp with time zone,
  "release_remarks" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "room_blocks_hotel_room_status_idx" ON "room_blocks" ("hotel_id", "room_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "room_blocks_room_dates_idx" ON "room_blocks" ("room_id", "start_date", "end_date");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "room_allocations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "hotel_id" uuid NOT NULL REFERENCES "hotels"("id") ON DELETE cascade,
  "room_id" uuid NOT NULL REFERENCES "rooms"("id") ON DELETE restrict,
  "category_id" uuid NOT NULL REFERENCES "room_categories"("id") ON DELETE restrict,
  "reservation_code" text NOT NULL,
  "guest_name" text NOT NULL,
  "source" "allocation_source" DEFAULT 'direct' NOT NULL,
  "channel_name" text,
  "check_in_date" date NOT NULL,
  "check_out_date" date NOT NULL,
  "status" "allocation_status" DEFAULT 'confirmed' NOT NULL,
  "notes" text,
  "created_by" text REFERENCES "user"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "room_allocations_hotel_code_unique" ON "room_allocations" ("hotel_id", "reservation_code");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "room_allocations_hotel_room_status_idx" ON "room_allocations" ("hotel_id", "room_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "room_allocations_room_dates_idx" ON "room_allocations" ("room_id", "check_in_date", "check_out_date");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ota_sync_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "hotel_id" uuid NOT NULL REFERENCES "hotels"("id") ON DELETE cascade,
  "channel_name" text NOT NULL,
  "trigger_event" text NOT NULL,
  "status" "ota_sync_status" NOT NULL,
  "affected_category_id" uuid REFERENCES "room_categories"("id") ON DELETE set null,
  "affected_room_id" uuid REFERENCES "rooms"("id") ON DELETE set null,
  "central_available_count" integer DEFAULT 0 NOT NULL,
  "ota_reported_count" integer,
  "conflict_details" text,
  "conflict_status" "ota_conflict_status",
  "triggered_by" text REFERENCES "user"("id") ON DELETE set null,
  "resolved_by" text REFERENCES "user"("id") ON DELETE set null,
  "resolved_at" timestamp with time zone,
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ota_sync_logs_hotel_created_idx" ON "ota_sync_logs" ("hotel_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ota_sync_logs_hotel_status_idx" ON "ota_sync_logs" ("hotel_id", "status");
