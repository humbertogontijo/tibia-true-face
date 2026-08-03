CREATE TABLE IF NOT EXISTS "observer_connection" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"device_identification" text NOT NULL,
	"bearer_token_encrypted" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"worlds" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"last_ok_at" timestamp,
	"last_error" text,
	"last_refreshed_at" timestamp,
	"rules_ensured_for_ss_ms" bigint,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "observer_connection" ADD CONSTRAINT "observer_connection_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "observer_connection_user_id_unique" ON "observer_connection" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "observer_connection_status_idx" ON "observer_connection" USING btree ("status");
