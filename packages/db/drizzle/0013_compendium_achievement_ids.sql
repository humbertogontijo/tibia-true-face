TRUNCATE "compendium_achievements";--> statement-breakpoint
ALTER TABLE "compendium_achievements" DROP CONSTRAINT "compendium_achievements_owner_kind_owner_id_slug_pk";--> statement-breakpoint
DROP INDEX "compendium_achievements_slug_idx";--> statement-breakpoint
ALTER TABLE "compendium_achievements" RENAME COLUMN "slug" TO "achievement_id";--> statement-breakpoint
ALTER TABLE "compendium_achievements" ADD CONSTRAINT "compendium_achievements_owner_kind_owner_id_achievement_id_pk" PRIMARY KEY("owner_kind","owner_id","achievement_id");--> statement-breakpoint
CREATE INDEX "compendium_achievements_achievement_id_idx" ON "compendium_achievements" USING btree ("achievement_id");--> statement-breakpoint
ALTER TABLE "compendium_bestiary" DROP COLUMN IF EXISTS "display_name";--> statement-breakpoint
ALTER TABLE "compendium_bosstiary" DROP COLUMN IF EXISTS "display_name";
