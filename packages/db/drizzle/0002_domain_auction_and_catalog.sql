-- Listing domain: rename `auctions` → `auction` (one row = one Tibia character trade auction).
-- Junctions already use `auction_*` + `auction_row_id` in 0001; only repoint FKs to `auction` after the rename.
-- Worker idempotence: `bazaar_worker_state` → `auction_worker_state`.
-- Character: `character_tibia_data` → `character_data`, `tibia_data_id` → `character_data_id`, overflow columns.
-- New wiki + Tibia Data singleton domain tables (see `src/schema.ts`).

--> statement-breakpoint
ALTER TABLE "characters" DROP CONSTRAINT "characters_tibia_data_id_character_tibia_data_id_fk";
--> statement-breakpoint
ALTER TABLE "characters" DROP CONSTRAINT "characters_auction_id_auctions_auction_id_fk";
--> statement-breakpoint
ALTER TABLE "auction_featured_items" DROP CONSTRAINT "auction_featured_items_auction_row_id_auctions_id_fk";
--> statement-breakpoint
ALTER TABLE "auction_mounts" DROP CONSTRAINT "auction_mounts_auction_row_id_auctions_id_fk";
--> statement-breakpoint
ALTER TABLE "auction_outfits" DROP CONSTRAINT "auction_outfits_auction_row_id_auctions_id_fk";
--> statement-breakpoint
ALTER TABLE "auction_quests" DROP CONSTRAINT "auction_quests_auction_row_id_auctions_id_fk";
--> statement-breakpoint
ALTER TABLE "auction_store_items" DROP CONSTRAINT "auction_store_items_auction_row_id_auctions_id_fk";
--> statement-breakpoint
ALTER TABLE "auction_store_mounts" DROP CONSTRAINT "auction_store_mounts_auction_row_id_auctions_id_fk";
--> statement-breakpoint
ALTER TABLE "auction_store_outfits" DROP CONSTRAINT "auction_store_outfits_auction_row_id_auctions_id_fk";
--> statement-breakpoint
ALTER TABLE "character_tibia_data" DROP CONSTRAINT "character_tibia_data_character_id_characters_id_fk";
--> statement-breakpoint
ALTER TABLE "auctions" RENAME TO "auction";
--> statement-breakpoint
ALTER TABLE "auction" RENAME CONSTRAINT "auctions_pkey" TO "auction_pkey";
--> statement-breakpoint
ALTER TABLE "auction" RENAME CONSTRAINT "auctions_auction_id_unique" TO "auction_auction_id_unique";
--> statement-breakpoint
ALTER INDEX "auctions_character_name_idx" RENAME TO "auction_character_name_idx";
--> statement-breakpoint
ALTER TABLE "auction" DROP COLUMN "scraped_at";
--> statement-breakpoint
ALTER TABLE "bazaar_worker_state" RENAME TO "auction_worker_state";
--> statement-breakpoint
ALTER TABLE "auction_featured_items" ADD CONSTRAINT "auction_featured_items_auction_row_id_auction_id_fk" FOREIGN KEY ("auction_row_id") REFERENCES "public"."auction"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "auction_mounts" ADD CONSTRAINT "auction_mounts_auction_row_id_auction_id_fk" FOREIGN KEY ("auction_row_id") REFERENCES "public"."auction"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "auction_outfits" ADD CONSTRAINT "auction_outfits_auction_row_id_auction_id_fk" FOREIGN KEY ("auction_row_id") REFERENCES "public"."auction"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "auction_quests" ADD CONSTRAINT "auction_quests_auction_row_id_auction_id_fk" FOREIGN KEY ("auction_row_id") REFERENCES "public"."auction"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "auction_store_items" ADD CONSTRAINT "auction_store_items_auction_row_id_auction_id_fk" FOREIGN KEY ("auction_row_id") REFERENCES "public"."auction"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "auction_store_mounts" ADD CONSTRAINT "auction_store_mounts_auction_row_id_auction_id_fk" FOREIGN KEY ("auction_row_id") REFERENCES "public"."auction"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "auction_store_outfits" ADD CONSTRAINT "auction_store_outfits_auction_row_id_auction_id_fk" FOREIGN KEY ("auction_row_id") REFERENCES "public"."auction"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "character_tibia_data" RENAME TO "character_data";
--> statement-breakpoint
ALTER TABLE "character_data" RENAME CONSTRAINT "character_tibia_data_pkey" TO "character_data_pkey";
--> statement-breakpoint
ALTER INDEX "character_tibia_data_character_id_idx" RENAME TO "character_data_character_id_idx";
--> statement-breakpoint
ALTER INDEX "character_tibia_data_character_information_ts_idx" RENAME TO "character_data_character_information_ts_idx";
--> statement-breakpoint
ALTER TABLE "character_data" ADD COLUMN "extra" jsonb;
--> statement-breakpoint
ALTER TABLE "character_data" ADD COLUMN "deleted_at" timestamp;
--> statement-breakpoint
ALTER TABLE "character_data" ADD CONSTRAINT "character_data_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "characters" RENAME COLUMN "tibia_data_id" TO "character_data_id";
--> statement-breakpoint
ALTER TABLE "characters" ADD CONSTRAINT "characters_character_data_id_character_data_id_fk" FOREIGN KEY ("character_data_id") REFERENCES "public"."character_data"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "characters" ADD CONSTRAINT "characters_auction_id_auction_auction_id_fk" FOREIGN KEY ("auction_id") REFERENCES "public"."auction"("auction_id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE TABLE "achievement" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"grade" integer,
	"points" integer,
	"secret" boolean DEFAULT false NOT NULL,
	"description" text,
	"spoiler" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	"extra" jsonb
);
--> statement-breakpoint
CREATE TABLE "outfit" (
	"name" text PRIMARY KEY NOT NULL,
	"male_id" text,
	"female_id" text,
	"primarytype" text,
	"premium" boolean,
	"achievement" text,
	"bought" boolean,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	"extra" jsonb
);
--> statement-breakpoint
CREATE TABLE "quest" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"premium" boolean,
	"lvl" text,
	"lvlrec" text,
	"location" text,
	"legend" text,
	"reward" text,
	"type" text,
	"aka" text,
	"implemented" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	"extra" jsonb
);
--> statement-breakpoint
CREATE TABLE "item" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"actualname" text,
	"upgradeclass" integer,
	"itemid" text,
	"levelrequired" integer,
	"primarytype" text,
	"objectclass" text,
	"slot" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	"extra" jsonb
);
--> statement-breakpoint
CREATE TABLE "mount" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"mount_id" text,
	"speed" integer,
	"achievement" text,
	"bought" boolean,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	"extra" jsonb
);
--> statement-breakpoint
CREATE TABLE "bestiary" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"bestiary_class" text,
	"bestiary_level" text,
	"creatureclass" text,
	"location" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	"extra" jsonb
);
--> statement-breakpoint
CREATE TABLE "bosstiary" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"bosstiary_class" text,
	"creatureclass" text,
	"location" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	"extra" jsonb
);
--> statement-breakpoint
CREATE TABLE "world" (
	"id" text PRIMARY KEY DEFAULT 'singleton' NOT NULL,
	"last_synced_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	"extra" jsonb
);
--> statement-breakpoint
CREATE TABLE "boostable_bosses" (
	"id" text PRIMARY KEY DEFAULT 'singleton' NOT NULL,
	"last_synced_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	"extra" jsonb
);
--> statement-breakpoint
CREATE TABLE "creature" (
	"id" text PRIMARY KEY DEFAULT 'singleton' NOT NULL,
	"last_synced_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	"extra" jsonb
);
--> statement-breakpoint
CREATE TABLE "fansite" (
	"id" text PRIMARY KEY DEFAULT 'singleton' NOT NULL,
	"last_synced_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	"extra" jsonb
);
--> statement-breakpoint
CREATE TABLE "guild" (
	"id" text PRIMARY KEY DEFAULT 'singleton' NOT NULL,
	"last_synced_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	"extra" jsonb
);
--> statement-breakpoint
CREATE TABLE "highscore" (
	"id" text PRIMARY KEY DEFAULT 'singleton' NOT NULL,
	"last_synced_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	"extra" jsonb
);
--> statement-breakpoint
CREATE TABLE "house" (
	"id" text PRIMARY KEY DEFAULT 'singleton' NOT NULL,
	"last_synced_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	"extra" jsonb
);
--> statement-breakpoint
CREATE TABLE "news" (
	"id" text PRIMARY KEY DEFAULT 'singleton' NOT NULL,
	"last_synced_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	"extra" jsonb
);
--> statement-breakpoint
CREATE TABLE "spell" (
	"id" text PRIMARY KEY DEFAULT 'singleton' NOT NULL,
	"last_synced_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	"extra" jsonb
);
