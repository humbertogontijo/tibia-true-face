CREATE TABLE IF NOT EXISTS "auction_items" (
	"auction_row_id" bigint NOT NULL,
	"item_key" text NOT NULL,
	CONSTRAINT "auction_items_auction_row_id_item_key_pk" PRIMARY KEY("auction_row_id","item_key")
);
--> statement-breakpoint
ALTER TABLE "auction_items" ADD CONSTRAINT "auction_items_auction_row_id_auction_id_fk" FOREIGN KEY ("auction_row_id") REFERENCES "public"."auction"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "auction_items_item_key_idx" ON "auction_items" USING btree ("item_key");
--> statement-breakpoint
INSERT INTO "auction_items" ("auction_row_id", "item_key")
SELECT a.id, elem.value
FROM "auction" a
CROSS JOIN LATERAL jsonb_array_elements_text(COALESCE(a.items, '[]'::jsonb)) AS elem(value)
WHERE btrim(elem.value) <> ''
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "auction_items" ("auction_row_id", "item_key")
SELECT af.auction_row_id, af.item_key
FROM "auction_featured_items" af
ON CONFLICT DO NOTHING;
