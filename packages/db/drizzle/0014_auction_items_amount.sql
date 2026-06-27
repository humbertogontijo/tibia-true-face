ALTER TABLE "auction_items" ADD COLUMN IF NOT EXISTS "amount" integer DEFAULT 1 NOT NULL;
