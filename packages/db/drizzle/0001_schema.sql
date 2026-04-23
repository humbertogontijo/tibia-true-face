CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"accountId" text NOT NULL,
	"providerId" text NOT NULL,
	"userId" text NOT NULL,
	"accessToken" text,
	"refreshToken" text,
	"idToken" text,
	"accessTokenExpiresAt" timestamp,
	"refreshTokenExpiresAt" timestamp,
	"scope" text,
	"password" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);

--> statement-breakpoint
CREATE TABLE "auction_achievements" (
	"auction_row_id" bigint NOT NULL,
	"slug" text NOT NULL,
	CONSTRAINT "auction_achievements_auction_row_id_slug_pk" PRIMARY KEY("auction_row_id","slug")
);
--> statement-breakpoint
CREATE TABLE "auction_bestiary" (
	"auction_row_id" bigint NOT NULL,
	"slug" text NOT NULL,
	"step" integer NOT NULL,
	"kills" integer NOT NULL,
	"mastery_unlocked" boolean DEFAULT false NOT NULL,
	"display_name" text,
	CONSTRAINT "auction_bestiary_auction_row_id_slug_pk" PRIMARY KEY("auction_row_id","slug")
);
--> statement-breakpoint
CREATE TABLE "auction_bosstiary" (
	"auction_row_id" bigint NOT NULL,
	"slug" text NOT NULL,
	"step" integer NOT NULL,
	"kills" integer NOT NULL,
	"display_name" text,
	CONSTRAINT "auction_bosstiary_auction_row_id_slug_pk" PRIMARY KEY("auction_row_id","slug")
);
--> statement-breakpoint
CREATE TABLE "auction_featured_items" (
	"auction_row_id" bigint NOT NULL,
	"item_key" text NOT NULL,
	CONSTRAINT "auction_featured_items_auction_row_id_item_key_pk" PRIMARY KEY("auction_row_id","item_key")
);
--> statement-breakpoint
CREATE TABLE "auction_mounts" (
	"auction_row_id" bigint NOT NULL,
	"mount_id" text NOT NULL,
	CONSTRAINT "auction_mounts_auction_row_id_mount_id_pk" PRIMARY KEY("auction_row_id","mount_id")
);
--> statement-breakpoint
CREATE TABLE "auction_outfits" (
	"auction_row_id" bigint NOT NULL,
	"look_type_id" text NOT NULL,
	"type" integer NOT NULL,
	CONSTRAINT "auction_outfits_auction_row_id_look_type_id_type_pk" PRIMARY KEY("auction_row_id","look_type_id","type")
);
--> statement-breakpoint
CREATE TABLE "auction_quests" (
	"auction_row_id" bigint NOT NULL,
	"quest_key" text NOT NULL,
	CONSTRAINT "auction_quests_auction_row_id_quest_key_pk" PRIMARY KEY("auction_row_id","quest_key")
);
--> statement-breakpoint
CREATE TABLE "auction_store_items" (
	"auction_row_id" bigint NOT NULL,
	"name" text NOT NULL,
	"amount" integer NOT NULL,
	CONSTRAINT "auction_store_items_auction_row_id_name_pk" PRIMARY KEY("auction_row_id","name")
);
--> statement-breakpoint
CREATE TABLE "auction_store_mounts" (
	"auction_row_id" bigint NOT NULL,
	"mount_id" text NOT NULL,
	CONSTRAINT "auction_store_mounts_auction_row_id_mount_id_pk" PRIMARY KEY("auction_row_id","mount_id")
);
--> statement-breakpoint
CREATE TABLE "auction_store_outfits" (
	"auction_row_id" bigint NOT NULL,
	"look_type_id" text NOT NULL,
	"type" integer NOT NULL,
	CONSTRAINT "auction_store_outfits_auction_row_id_look_type_id_type_pk" PRIMARY KEY("auction_row_id","look_type_id","type")
);
--> statement-breakpoint
CREATE TABLE "auctions" (
	"id" bigint PRIMARY KEY DEFAULT snowflake_id() NOT NULL,
	"auction_id" integer NOT NULL,
	"character_name" text NOT NULL,
	"bid_value" integer,
	"has_been_bidded" boolean,
	"auction_end" timestamp,
	"scraped_at" timestamp DEFAULT now() NOT NULL,
	"html_sha256" text,
	"world" text,
	"level" integer,
	"vocation" text,
	"sex" text,
	"skills" jsonb,
	"achievement_points" integer,
	"boss_points" integer,
	"hunting_task_points" integer,
	"outfit" jsonb,
	"transfer" boolean,
	"charm_expansion" boolean,
	"charm_points_total" integer,
	"hireling_count" integer,
	"hireling_jobs" integer,
	"hireling_outfits" integer,
	"hunting_slot" boolean,
	"prey_slot" boolean,
	"animus_masteries" integer,
	"imbuements" jsonb,
	"quests" jsonb,
	"items" jsonb,
	"gem_lesser" integer,
	"gem_regular" integer,
	"gem_greater" integer,
	"greater_gems" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "auctions_auction_id_unique" UNIQUE("auction_id")
);
--> statement-breakpoint
CREATE TABLE "bazaar_worker_state" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "character_achievements" (
	"character_id" bigint NOT NULL,
	"slug" text NOT NULL,
	CONSTRAINT "character_achievements_character_id_slug_pk" PRIMARY KEY("character_id","slug")
);
--> statement-breakpoint
CREATE TABLE "character_bestiary" (
	"character_id" bigint NOT NULL,
	"slug" text NOT NULL,
	"step" integer NOT NULL,
	"kills" integer NOT NULL,
	"mastery_unlocked" boolean DEFAULT false NOT NULL,
	"display_name" text,
	CONSTRAINT "character_bestiary_character_id_slug_pk" PRIMARY KEY("character_id","slug")
);
--> statement-breakpoint
CREATE TABLE "character_bosstiary" (
	"character_id" bigint NOT NULL,
	"slug" text NOT NULL,
	"step" integer NOT NULL,
	"kills" integer NOT NULL,
	"display_name" text,
	CONSTRAINT "character_bosstiary_character_id_slug_pk" PRIMARY KEY("character_id","slug")
);
--> statement-breakpoint
CREATE TABLE "character_tibia_data" (
	"id" bigint PRIMARY KEY DEFAULT snowflake_id() NOT NULL,
	"character_id" bigint NOT NULL,
	"information_timestamp" timestamp NOT NULL,
	"name" text,
	"title" text,
	"unlocked_titles" integer,
	"sex" text,
	"vocation" text,
	"level" integer,
	"world" text,
	"residence" text,
	"achievement_points" integer,
	"last_login" timestamp,
	"account_status" text,
	"comment" text,
	"guild_name" text,
	"guild_rank" text,
	"account_created" timestamp,
	"loyalty_title" text,
	"achievements" jsonb,
	"other_characters" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "characters" (
	"id" bigint PRIMARY KEY DEFAULT snowflake_id() NOT NULL,
	"name" text NOT NULL,
	"auction_id" integer,
	"outfit" jsonb,
	"tibia_data_id" bigint,
	"provenance" integer DEFAULT 0 NOT NULL,
	"source_updated_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "characters_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "rarity_catalog" (
	"metric" text NOT NULL,
	"slug" text NOT NULL,
	"holder_count" integer NOT NULL,
	CONSTRAINT "rarity_catalog_metric_slug_pk" PRIMARY KEY("metric","slug")
);
--> statement-breakpoint
CREATE TABLE "rarity_curated" (
	"domain" text NOT NULL,
	"key" text NOT NULL,
	"note" text,
	CONSTRAINT "rarity_curated_domain_key_pk" PRIMARY KEY("domain","key")
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expiresAt" timestamp NOT NULL,
	"token" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	"ipAddress" text,
	"userAgent" text,
	"userId" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"emailVerified" boolean DEFAULT false NOT NULL,
	"image" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "user_characters" (
	"user_id" text NOT NULL,
	"character_id" bigint NOT NULL,
	"verification_token" text NOT NULL,
	"verified_at" timestamp,
	"verification_attempts" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_characters_user_id_character_id_pk" PRIMARY KEY("user_id","character_id")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expiresAt" timestamp NOT NULL,
	"createdAt" timestamp DEFAULT now(),
	"updatedAt" timestamp DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auction_achievements" ADD CONSTRAINT "auction_achievements_auction_row_id_auctions_id_fk" FOREIGN KEY ("auction_row_id") REFERENCES "public"."auctions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auction_bestiary" ADD CONSTRAINT "auction_bestiary_auction_row_id_auctions_id_fk" FOREIGN KEY ("auction_row_id") REFERENCES "public"."auctions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auction_bosstiary" ADD CONSTRAINT "auction_bosstiary_auction_row_id_auctions_id_fk" FOREIGN KEY ("auction_row_id") REFERENCES "public"."auctions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auction_featured_items" ADD CONSTRAINT "auction_featured_items_auction_row_id_auctions_id_fk" FOREIGN KEY ("auction_row_id") REFERENCES "public"."auctions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auction_mounts" ADD CONSTRAINT "auction_mounts_auction_row_id_auctions_id_fk" FOREIGN KEY ("auction_row_id") REFERENCES "public"."auctions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auction_outfits" ADD CONSTRAINT "auction_outfits_auction_row_id_auctions_id_fk" FOREIGN KEY ("auction_row_id") REFERENCES "public"."auctions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auction_quests" ADD CONSTRAINT "auction_quests_auction_row_id_auctions_id_fk" FOREIGN KEY ("auction_row_id") REFERENCES "public"."auctions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auction_store_items" ADD CONSTRAINT "auction_store_items_auction_row_id_auctions_id_fk" FOREIGN KEY ("auction_row_id") REFERENCES "public"."auctions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auction_store_mounts" ADD CONSTRAINT "auction_store_mounts_auction_row_id_auctions_id_fk" FOREIGN KEY ("auction_row_id") REFERENCES "public"."auctions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auction_store_outfits" ADD CONSTRAINT "auction_store_outfits_auction_row_id_auctions_id_fk" FOREIGN KEY ("auction_row_id") REFERENCES "public"."auctions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_achievements" ADD CONSTRAINT "character_achievements_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_bestiary" ADD CONSTRAINT "character_bestiary_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_bosstiary" ADD CONSTRAINT "character_bosstiary_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_tibia_data" ADD CONSTRAINT "character_tibia_data_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_characters" ADD CONSTRAINT "user_characters_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_characters" ADD CONSTRAINT "user_characters_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "auction_achievements_slug_idx" ON "auction_achievements" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "auction_bestiary_slug_idx" ON "auction_bestiary" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "auction_bosstiary_slug_idx" ON "auction_bosstiary" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "auction_featured_items_item_key_idx" ON "auction_featured_items" USING btree ("item_key");--> statement-breakpoint
CREATE INDEX "auction_mounts_row_idx" ON "auction_mounts" USING btree ("auction_row_id");--> statement-breakpoint
CREATE INDEX "auction_outfits_row_idx" ON "auction_outfits" USING btree ("auction_row_id");--> statement-breakpoint
CREATE INDEX "auction_quests_quest_key_idx" ON "auction_quests" USING btree ("quest_key");--> statement-breakpoint
CREATE INDEX "auction_store_items_row_idx" ON "auction_store_items" USING btree ("auction_row_id");--> statement-breakpoint
CREATE INDEX "auction_store_mounts_row_idx" ON "auction_store_mounts" USING btree ("auction_row_id");--> statement-breakpoint
CREATE INDEX "auction_store_outfits_row_idx" ON "auction_store_outfits" USING btree ("auction_row_id");--> statement-breakpoint
CREATE INDEX "auctions_character_name_idx" ON "auctions" USING btree ("character_name");--> statement-breakpoint
CREATE INDEX "character_achievements_slug_idx" ON "character_achievements" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "character_bestiary_slug_idx" ON "character_bestiary" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "character_bosstiary_slug_idx" ON "character_bosstiary" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "character_tibia_data_character_id_idx" ON "character_tibia_data" USING btree ("character_id");--> statement-breakpoint
CREATE INDEX "character_tibia_data_character_information_ts_idx" ON "character_tibia_data" USING btree ("character_id","information_timestamp");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" USING btree ("userId");--> statement-breakpoint
CREATE UNIQUE INDEX "user_characters_token_unique" ON "user_characters" USING btree ("verification_token");