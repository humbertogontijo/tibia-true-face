import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'bun:test'
import { getPublicWikiCatalog } from '../../../scrapers/tibia-wiki/src/publicCatalog.ts'
import { extractAccountSetAchievementsFormHtml } from './extractAccountSetAchievementsForm'
import { parseTibiaAchievementPaste } from './achievementPaste'
import { resolveAchievementIdForAuctionTitle } from './catalog/achievementCatalogLookup'

const accountFixturePath = join(
  import.meta.dir,
  '../fixtures/tibia-account-display-character-achievements.html',
)

describe('parseTibiaAchievementPaste — Tibia account “Display Character Achievements” HTML', () => {
  const raw = readFileSync(accountFixturePath, 'utf8')
  const wiki = getPublicWikiCatalog()

  it('parses the saved account page (full document)', () => {
    expect(raw).toContain('Display Character Achievements')

    const parsed = parseTibiaAchievementPaste(raw, wiki)
    expect(parsed.mode).toBe('html')
    expect(parsed.catalog.length).toBe(473)
    expect(parsed.earnedIds.length).toBe(378)

    const friendId = resolveAchievementIdForAuctionTitle(wiki, 'A Friend in Need')
    expect(friendId).toBeTruthy()
    const friend = parsed.catalog.find((c) => c.achievementId === friendId)
    expect(friend?.displayName).toBe('A Friend in Need')
    expect(friend?.secret).toBe(true)
    expect(friend?.grade).toBe(1)
    expect(parsed.earnedIds).toContain(friendId!)
  })

  it('matches the same result when only the setachievements form is pasted', () => {
    const formOnly = extractAccountSetAchievementsFormHtml(raw)
    expect(formOnly).not.toBeNull()
    expect(formOnly!.length).toBeGreaterThan(10_000)

    const full = parseTibiaAchievementPaste(raw, wiki)
    const narrow = parseTibiaAchievementPaste(formOnly!, wiki)
    expect(narrow.mode).toBe('html')
    expect(narrow.catalog.length).toBe(full.catalog.length)
    expect(narrow.earnedIds).toEqual(full.earnedIds)
  })
})
