/**
 * Legacy: migration `0004_auctions_characters_refactor.sql` backfills junction tables.
 * This script is kept as a stub so `bun run backfill-compendium` does not break old docs.
 */
async function main() {
  console.error(
    'backfill-compendium: no-op — use database migration 0004 for compendium backfill.',
  )
  process.exit(0)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
