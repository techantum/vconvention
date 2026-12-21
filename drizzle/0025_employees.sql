-- Hotel Management: Employee Management table & permissions
CREATE TABLE IF NOT EXISTS "employees" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "hotel_id" uuid NOT NULL REFERENCES "public"."hotels"("id") ON DELETE cascade,
  "name" text NOT NULL,
  "role" text NOT NULL,
  "floor" text NOT NULL,
  "shift" text NOT NULL,
  "phone" text,
  "email" text,
  "status" "public"."hotel_status" DEFAULT 'active' NOT NULL,
  "created_by" text REFERENCES "public"."user"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "employees_hotel_status_idx"
  ON "public"."employees" ("hotel_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "employees_hotel_created_idx"
  ON "public"."employees" ("hotel_id", "created_at");
--> statement-breakpoint
INSERT INTO "permissions" ("key", "resource", "action", "description")
SELECT
  'employee_management.' || actions.action,
  'employee_management',
  actions.action::"permission_action",
  actions.action || ' employee management'
FROM (VALUES
  ('view'),
  ('create'),
  ('update'),
  ('delete')
) AS actions(action)
ON CONFLICT ("key") DO NOTHING;
--> statement-breakpoint
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT roles.id, permissions.id
FROM "roles"
INNER JOIN "permissions" ON permissions.resource = 'employee_management'
WHERE roles.key = 'super_admin'
ON CONFLICT DO NOTHING;
