-- Align persisted achievement keys with slugify(normalizeAchievementTitleForSlug(name)): TibiaWiki
-- titles like "Fire Devil (Achievement)" used to slug as `fire_devil_achievement`; shorten to `fire_devil`.
-- Also matches any slug ending in `_achievement` (includes rare multi-word Tibia titles like "Grand Achievement" →
-- `grand_achievement` becoming `grand`). Rebuild `rarity_catalog` after migrating if you rely on population stats.

-- Drop duplicate long-form row when the canonical slug row already exists -------------------------------
DELETE FROM "rarity_catalog" AS dup
 USING "rarity_catalog" AS keep
WHERE dup.metric = 'achievement'
  AND keep.metric = 'achievement'
  AND dup.slug LIKE '%\_achievement' ESCAPE '\'
  AND keep.slug = LEFT(dup.slug, CHAR_LENGTH(dup.slug) - CHAR_LENGTH('_achievement'))
  ;
--> statement-breakpoint
DELETE FROM "compendium_achievements" AS dup
 USING "compendium_achievements" AS keep
WHERE dup.owner_kind = keep.owner_kind
  AND dup.owner_id = keep.owner_id
  AND dup.slug LIKE '%\_achievement' ESCAPE '\'
  AND keep.slug = LEFT(dup.slug, CHAR_LENGTH(dup.slug) - CHAR_LENGTH('_achievement'))
  ;
--> statement-breakpoint
DELETE FROM "achievement" AS dup
 USING "achievement" AS keep
WHERE dup.slug LIKE '%\_achievement' ESCAPE '\'
  AND keep.slug = LEFT(dup.slug, CHAR_LENGTH(dup.slug) - CHAR_LENGTH('_achievement'))
  ;
--> statement-breakpoint
UPDATE "achievement"
 SET
  slug = LEFT(slug, CHAR_LENGTH(slug) - CHAR_LENGTH('_achievement')),
  updated_at = now()
WHERE slug LIKE '%\_achievement' ESCAPE '\'
  ;
--> statement-breakpoint
UPDATE "compendium_achievements"
 SET slug = LEFT(slug, CHAR_LENGTH(slug) - CHAR_LENGTH('_achievement'))
WHERE slug LIKE '%\_achievement' ESCAPE '\'
  ;
--> statement-breakpoint
UPDATE "rarity_catalog"
 SET slug = LEFT(slug, CHAR_LENGTH(slug) - CHAR_LENGTH('_achievement'))
WHERE metric = 'achievement'
  AND slug LIKE '%\_achievement' ESCAPE '\'
  ;
