-- Store cart lines keyed by Tibia client object id (was display name).
TRUNCATE "auction_store_items";--> statement-breakpoint
ALTER TABLE "auction_store_items" DROP CONSTRAINT "auction_store_items_auction_row_id_name_pk";--> statement-breakpoint
ALTER TABLE "auction_store_items" RENAME COLUMN "name" TO "item_key";--> statement-breakpoint
ALTER TABLE "auction_store_items" ADD CONSTRAINT "auction_store_items_auction_row_id_item_key_pk" PRIMARY KEY("auction_row_id","item_key");--> statement-breakpoint
CREATE INDEX "auction_store_items_item_key_idx" ON "auction_store_items" USING btree ("item_key");
