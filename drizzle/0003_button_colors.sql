ALTER TABLE "branding_settings" ADD COLUMN IF NOT EXISTS "primary_button_text_color" text DEFAULT '#FFFFFF' NOT NULL;
--> statement-breakpoint
ALTER TABLE "branding_settings" ADD COLUMN IF NOT EXISTS "secondary_button_color" text DEFAULT '#FFFFFF' NOT NULL;
--> statement-breakpoint
ALTER TABLE "branding_settings" ADD COLUMN IF NOT EXISTS "secondary_button_text_color" text DEFAULT '#0F172A' NOT NULL;
