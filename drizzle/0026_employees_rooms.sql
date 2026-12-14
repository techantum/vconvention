-- Hotel Management: Add optional rooms assignment column to employees
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "rooms" text;
