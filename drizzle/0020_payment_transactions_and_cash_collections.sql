CREATE TABLE IF NOT EXISTS "payment_transactions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "hotel_id" uuid NOT NULL REFERENCES "hotels"("id") ON DELETE CASCADE,
  "walk_in_id" uuid REFERENCES "walk_in_bookings"("id") ON DELETE SET NULL,
  "allocation_id" uuid REFERENCES "room_allocations"("id") ON DELETE SET NULL,
  "booking_code" text,
  "guest_name" text,
  "payment_type" text DEFAULT 'payment' NOT NULL,
  "method" text NOT NULL,
  "flow" text DEFAULT 'terminal' NOT NULL,
  "provider" text DEFAULT 'manual' NOT NULL,
  "provider_payment_id" text,
  "provider_reference" text,
  "retrieval_reference_number" text,
  "amount" numeric(12, 2) NOT NULL,
  "refunded_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
  "currency" text DEFAULT 'INR' NOT NULL,
  "status" text DEFAULT 'pending' NOT NULL,
  "idempotency_key" text NOT NULL,
  "failure_reason" text,
  "received_by" text,
  "notes" text,
  "created_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "payment_transactions_hotel_idempotency_unique"
  ON "payment_transactions" ("hotel_id", "idempotency_key");

CREATE INDEX IF NOT EXISTS "payment_transactions_hotel_status_idx"
  ON "payment_transactions" ("hotel_id", "status", "created_at");

CREATE TABLE IF NOT EXISTS "cash_collections" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "hotel_id" uuid NOT NULL REFERENCES "hotels"("id") ON DELETE CASCADE,
  "shift" text NOT NULL,
  "cashier_name" text NOT NULL,
  "previous_cashier_name" text DEFAULT '—' NOT NULL,
  "opening_balance" numeric(12, 2) DEFAULT '0' NOT NULL,
  "cash_collected" numeric(12, 2) DEFAULT '0' NOT NULL,
  "closing_balance" numeric(12, 2) DEFAULT '0' NOT NULL,
  "status" text DEFAULT 'Drawer Open' NOT NULL,
  "created_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "cash_collections_hotel_created_idx"
  ON "cash_collections" ("hotel_id", "created_at");
