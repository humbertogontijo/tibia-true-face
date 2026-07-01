CREATE TABLE IF NOT EXISTS "mini_world_change_state" (
	"world_name" text PRIMARY KEY NOT NULL,
	"active_titles" jsonb NOT NULL,
	"observed_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mini_world_change_state_observed_at_idx" ON "mini_world_change_state" USING btree ("observed_at");
