ALTER TABLE "branding_settings"
  ADD COLUMN IF NOT EXISTS "primary_color" text DEFAULT '#4F46E5' NOT NULL,
  ADD COLUMN IF NOT EXISTS "secondary_color" text DEFAULT '#0F172A' NOT NULL,
  ADD COLUMN IF NOT EXISTS "font_family" text DEFAULT 'Inter' NOT NULL,
  ADD COLUMN IF NOT EXISTS "paragraph_size" text DEFAULT '14px' NOT NULL,
  ADD COLUMN IF NOT EXISTS "h1_size" text DEFAULT '26px' NOT NULL,
  ADD COLUMN IF NOT EXISTS "h2_size" text DEFAULT '22px' NOT NULL,
  ADD COLUMN IF NOT EXISTS "h3_size" text DEFAULT '18px' NOT NULL,
  ADD COLUMN IF NOT EXISTS "h4_size" text DEFAULT '16px' NOT NULL,
  ADD COLUMN IF NOT EXISTS "h5_size" text DEFAULT '14px' NOT NULL,
  ADD COLUMN IF NOT EXISTS "h6_size" text DEFAULT '12px' NOT NULL,
  ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;