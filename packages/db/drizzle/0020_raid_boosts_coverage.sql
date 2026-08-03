CREATE TABLE IF NOT EXISTS "raid_state" (
	"world_name" text PRIMARY KEY NOT NULL,
	"announcements" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"observed_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "raid_state_observed_at_idx" ON "raid_state" USING btree ("observed_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "daily_boosts" (
	"id" text PRIMARY KEY DEFAULT 'current' NOT NULL,
	"boosted_creature_name" text,
	"boosted_creature_file_name" text,
	"boosted_boss_name" text,
	"boosted_boss_file_name" text,
	"observed_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "observer_connection" ADD COLUMN IF NOT EXISTS "raid_worlds" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "observer_connection" ADD COLUMN IF NOT EXISTS "raid_rules_ensured_at" timestamp;
