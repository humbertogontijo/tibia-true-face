CREATE INDEX IF NOT EXISTS "auction_auction_end_id_idx" ON "auction" ("auction_end" DESC NULLS LAST, "id");
CREATE INDEX IF NOT EXISTS "characters_auction_id_idx" ON "characters" ("auction_id") WHERE "auction_id" IS NOT NULL;
