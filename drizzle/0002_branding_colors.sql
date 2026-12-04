ALTER TABLE "branding_settings" ADD COLUMN IF NOT EXISTS "primary_button_color" text DEFAULT '#4F46E5' NOT NULL;
--> statement-breakpoint
ALTER TABLE "branding_settings" ADD COLUMN IF NOT EXISTS "active_status_color" text DEFAULT '#10B981' NOT NULL;
--> statement-breakpoint
ALTER TABLE "branding_settings" ADD COLUMN IF NOT EXISTS "hover_color" text DEFAULT '#4338CA' NOT NULL;
--> statement-breakpoint
UPDATE "branding_settings" SET "primary_button_color" = "primary_color" WHERE "primary_color" IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "branding_settings" DROP COLUMN IF EXISTS "primary_color";
--> statement-breakpoint
ALTER TABLE "branding_settings" DROP COLUMN IF EXISTS "secondary_color";
