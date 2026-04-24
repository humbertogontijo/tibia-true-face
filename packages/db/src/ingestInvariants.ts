/**
 * Invariants for compendium junction tables (`compendium_achievements`, `compendium_bestiary`, `compendium_bosstiary`).
 *
 * - `owner_kind = 'auction'`, `owner_id` = `auctions.id` — written by bazaar parse (`replaceAuctionRelationsFromParsed`).
 * - `owner_kind = 'character'`, `owner_id` = `characters.id` — written by verified owner input (`replaceCharacterInputCompendium`).
 *
 * Polymorphic `owner_id` is not enforced by PostgreSQL FKs; application code must keep kinds and ids aligned.
 */
export {}
