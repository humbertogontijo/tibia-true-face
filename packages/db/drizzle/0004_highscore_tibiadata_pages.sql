-- Replace singleton `highscore` with one row per `highscore_list` entry and page metadata.
DROP TABLE IF EXISTS "highscore";
CREATE TABLE "highscore" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"api_world" text NOT NULL,
	"category" text NOT NULL,
	"vocation_path" text NOT NULL,
	"page" integer NOT NULL,
	"fetched_at" timestamptz NOT NULL,
	"current_page" integer NOT NULL,
	"total_pages" integer NOT NULL,
	"total_records" integer NOT NULL,
	"highscore_age" integer,
	"tibiadata_timestamp" timestamptz,
	"rank" integer NOT NULL,
	"name" text NOT NULL,
	"vocation" text NOT NULL,
	"world" text NOT NULL,
	"level" integer NOT NULL,
	"value" integer NOT NULL
);
CREATE INDEX "highscore_page_idx" ON "highscore" ("api_world", "category", "vocation_path", "page");
