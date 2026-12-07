DO $$ BEGIN
  CREATE TYPE "public"."service_assignment_shift" AS ENUM('morning', 'evening', 'night');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "service_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "hotel_id" uuid NOT NULL REFERENCES "public"."hotels"("id") ON DELETE cascade,
  "manager_name" text NOT NULL,
  "role" text NOT NULL,
  "floor" text NOT NULL,
  "shift" "public"."service_assignment_shift" DEFAULT 'morning' NOT NULL,
  "escalation_contact" text,
  "on_duty" boolean DEFAULT true NOT NULL,
  "created_by" text REFERENCES "public"."user"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "service_assignments_hotel_duty_idx"
  ON "public"."service_assignments" ("hotel_id", "on_duty");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "service_assignments_hotel_created_idx"
  ON "public"."service_assignments" ("hotel_id", "created_at");
--> statement-breakpoint
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT roles.id, permissions.id
FROM "roles"
INNER JOIN "permissions" ON permissions.key IN (
  'service_manager_assignments.view',
  'service_manager_assignments.create',
  'service_manager_assignments.update'
)
WHERE roles.key = 'service_manager'
ON CONFLICT DO NOTHING;