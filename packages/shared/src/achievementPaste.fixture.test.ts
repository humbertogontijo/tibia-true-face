import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'bun:test'
import { extractAccountSetAchievementsFormHtml } from './extractAccountSetAchievementsForm'
import { parseTibiaAchievementPaste } from './achievementPaste'

const accountFixturePath = join(
  import.meta.dir,
  '../fixtures/tibia-account-display-character-achievements.html',
)

describe('parseTibiaAchievementPaste — Tibia account “Display Character Achievements” HTML', () => {
  const raw = readFileSync(accountFixturePath, 'utf8')

  it('parses the saved account page (full document)', () => {
    expect(raw).toContain('Display Character Achievements')

    const parsed = parseTibiaAchievementPaste(raw)
    expect(parsed.mode).toBe('html')
    expect(parsed.catalog.length).toBe(473)
    expect(parsed.earnedSlugs.length).toBe(378)

    const friend = parsed.catalog.find((c) => c.slug === 'a_friend_in_need')
    expect(friend?.displayName).toBe('A Friend in Need')
    expect(friend?.secret).toBe(true)
    expect(friend?.grade).toBe(1)
    expect(parsed.earnedSlugs).toContain('a_friend_in_need')
  })

  it('matches the same result when only the setachievements form is pasted', () => {
    const formOnly = extractAccountSetAchievementsFormHtml(raw)
    expect(formOnly).not.toBeNull()
    expect(formOnly!.length).toBeGreaterThan(10_000)

    const full = parseTibiaAchievementPaste(raw)
    const narrow = parseTibiaAchievementPaste(formOnly!)
    expect(narrow.mode).toBe('html')
    expect(narrow.catalog.length).toBe(full.catalog.length)
    expect(narrow.earnedSlugs).toEqual(full.earnedSlugs)
  })
})
