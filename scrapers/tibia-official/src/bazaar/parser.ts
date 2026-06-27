/**
 * Bazaar auction HTML parser (Tibia Char Bazaar markup; Unlicense reference implementation).
 */
import * as cheerio from 'cheerio'
import { bestiarySlugForAuctionName, bosstiarySlugForAuctionName } from '@tibia-true-face/shared/catalog-lookup'
import { outfitFromBazaarGifStem } from '@tibia-true-face/shared'
import type { CheerioAPI } from 'cheerio'
import type { AnyNode, Element } from 'domhandler'

function filterListTableEl(
  $: CheerioAPI,
  index: number,
  element: Element,
): boolean {
  const parentClasses = $(element).parent().attr('class')?.split(' ') ?? []
  return (
    index > 0 &&
    !parentClasses.some((className) => garbageClasses.has(className))
  )
}
import type {
  CharacterSkillsObject,
  Outfit,
  ParsedAchievementCatalog,
  ParsedBazaarAuction,
} from './types'
import {
  parseCharacterItemsFromHtml,
  parseMountsFromHtml,
  parseOutfitsFromHtml,
  parseStoreItemsFromHtml,
} from './postData'
import {
  type CharacterTradeSubtopic,
  CHARACTER_TRADE_SUBTOPIC_CURRENT,
  getAuctionHtml,
  postAuctionHtml,
  type RequestType,
} from './http'

const garbageClasses = new Set(['IndicateMoreEntries', 'LabelH'])

function trimAchievementStr(s: string): string {
  return s.replace(/\u00a0/g, ' ').trim()
}

function trHasGarbageClass($: CheerioAPI, tr: Element): boolean {
  const cls = ($(tr).attr('class') ?? '').split(/\s+/).filter(Boolean)
  return cls.some((c) => garbageClasses.has(c))
}

function stringToNumber(text: string): number {
  return +text.replace(/,/g, '')
}

/** Second segment of `.AuctionHeader` may be `Vocation: Royal Paladin` (labeled). */
function stripBazaarVocationHeaderLabel(vocationRaw: string): string {
  return vocationRaw.replace(/^vocation:\s*/i, '').trim()
}

function sanitizeHtmlString(html: string): string {
  return html.replace(/\u00a0/g, ' ')
}

/**
 * Tibia bazaar dates look like `Mar 23 2026, 10:00 CET`. ECMAScript `Date.parse` does not accept
 * `CET` / `CEST`, so map them to fixed offsets before parsing.
 */
function parseTibiaBazaarDateTime(text: string): number {
  const s = sanitizeHtmlString(text).trim()
  if (!s) return 0
  const withOffset = s
    .replace(/\bCET\b\s*$/i, '+01:00')
    .replace(/\bCEST\b\s*$/i, '+02:00')
  let ms = Date.parse(withOffset)
  if (!Number.isNaN(ms)) return Math.floor(ms / 1000)
  ms = Date.parse(s)
  if (!Number.isNaN(ms)) return Math.floor(ms / 1000)
  return 0
}

function findNumber(text: string): number {
  const [n] = text.match(/\d+/g) ?? ['-1']
  return +n
}

/** Parses kill counts like `38 x`, `9,927 x` from bazaar tables. */
function parseBazaarKillsCell(text: string): number {
  const cleaned = text.replace(/\u00a0/g, ' ').replace(/,/g, '').trim()
  const m = cleaned.match(/(\d+)/)
  return m ? +m[1] : 0
}

import {
  dedupeCompendiumAchievementIds,
  achievementSlugForStorage,
  achievementTextToSlug,
  normalizeStorageSlug,
} from '@tibia-true-face/shared'
import { resolveAchievementIdForAuctionTitle } from '@tibia-true-face/shared/catalog/achievementCatalogLookup'
import { getPublicWikiCatalog } from '@tibia-true-face/tibia-wiki'
import type { BestiaryProgress, BestiaryStep, BosstiaryProgress, BosstiaryStep } from '@tibia-true-face/shared'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export {
  achievementSlugForStorage,
  achievementTextToSlug,
  normalizeStorageSlug,
} from '@tibia-true-face/shared'

export class AuctionHtmlParser {
  maintenanceCheck($: CheerioAPI): boolean {
    return $('h1').text() === 'Downtime'
  }

  errorCheck($: CheerioAPI): boolean {
    const title = $('.Text:contains("Auction Details")').html()
    return !title
  }

  id($: CheerioAPI): number {
    const buttonElement = $('.DisplayOptionsButton a.BigButtonText').first()
    const onClickHandler = buttonElement.attr('onclick')
    if (!onClickHandler) throw new Error('auction id not found')
    const [, dirtyId] = onClickHandler.split('auctionid=')
    const [stringId] = dirtyId.split('&')
    return +stringId
  }

  nickname($: CheerioAPI): string {
    return $('.Auction .AuctionCharacterName').text().trim()
  }

  auctionEnd($: CheerioAPI): number {
    const timestampElement = $('.AuctionTimer')
    if (timestampElement.length) {
      const timestamp = timestampElement.attr('data-timestamp')
      if (timestamp) return +timestamp
    }
    const endLabel = $('.ShortAuctionDataLabel')
      .filter(
        (_, el) =>
          sanitizeHtmlString($(el).text()).trim() === 'Auction End:',
      )
      .first()
    const auctionEndElement = endLabel.next('.ShortAuctionDataValue')
    if (auctionEndElement.length) {
      return parseTibiaBazaarDateTime(auctionEndElement.text())
    }
    return 0
  }

  /** Winning / current / minimum bid in Tibia Coins (Char Bazaar), not gold. */
  bidValue($: CheerioAPI): number {
    return stringToNumber($('.ShortAuctionDataValue b').text())
  }

  hasBeenBidded($: CheerioAPI): boolean {
    const auctionStatus = $('.AuctionInfo').text()
    if (auctionStatus === 'cancelled') return false
    const bidElement = $('.ShortAuctionDataBidRow')
    const [bidText] = bidElement.text().split(':')
    return ['Winning Bid', 'Current Bid'].includes(bidText?.trim() ?? '')
  }

  outfitFromAuctionGif($: CheerioAPI) {
    const outfitElement = $('.AuctionOutfitImage')
    const src = outfitElement.attr('src')!
    const [, filename] = src.split('/outfits/')
    const [stem] = filename.split('.')
    return outfitFromBazaarGifStem(stem)
  }

  world($: CheerioAPI): string {
    return $('.AuctionHeader a').first().text().trim()
  }

  headerParts($: CheerioAPI): { level: number; vocation: string; sex: 'male' | 'female' } {
    const headerText = $('.AuctionHeader').text()
    const parts = headerText.split(' | ').map((s) => s.trim())
    const [characterInfo, vocation = '', sexRaw = ''] = parts
    const [, levelStr] = characterInfo.split(': ')
    const level = +String(levelStr).replace(/\D/g, '')
    const sex = sexRaw.toLowerCase() === 'female' ? 'female' : 'male'
    return {
      level,
      vocation: stripBazaarVocationHeaderLabel(vocation.trim()),
      sex,
    }
  }

  skills($: CheerioAPI): CharacterSkillsObject {
    const skillArray: number[] = []
    $('#General .TableContentContainer tbody')
      .children()
      .find('.LevelColumn')
      .parent()
      .parent()
      .children()
      .each((_, element) => {
        const ch = (element as Element).children as AnyNode[]
        const levelElement = ch[1]
        const percentageElement = ch[2]
        const level = $(levelElement as AnyNode).text()
        const pct = $('.PercentageString', percentageElement as AnyNode).text()
        const [percentage] = pct.split(' %')
        const rounded = Math.round(+percentage)
          .toString()
          .padStart(2, '0')
        skillArray.push(+`${level}.${rounded}`)
      })
    const [axe, club, distance, fishing, fist, magic, shielding, sword] =
      skillArray
    return {
      magic,
      club,
      fist,
      sword,
      fishing,
      axe,
      distance,
      shielding,
    }
  }

  achievementPoints($: CheerioAPI): number {
    const label = $('.LabelV:contains("Achievement Points:")')
    return stringToNumber(label.next().text())
  }

  charmExpansion($: CheerioAPI): boolean {
    return (
      $('.LabelV:contains("Charm Expansion:")').next().text().trim() === 'yes'
    )
  }

  animusMasteries($: CheerioAPI): number {
    return +$('.LabelV:contains("Animus Masteries unlocked:")').next().text()
  }

  huntingSlot($: CheerioAPI): boolean {
    return $('.LabelV:contains("Permanent Weekly Task Expansion:")')
      .next()
      .text()
      .includes('yes')
  }

  preySlot($: CheerioAPI): boolean {
    return (
      $('.LabelV:contains("Permanent Prey Slots:")').next().text().trim() ===
      '1'
    )
  }

  allCharmPoints($: CheerioAPI): number {
    const unspent = stringToNumber(
      $('.LabelV:contains("Available Charm Points:")').next().text(),
    )
    const spent = stringToNumber(
      $('.LabelV:contains("Spent Charm Points:")').next().text(),
    )
    return unspent + spent
  }

  hirelings($: CheerioAPI): { count: number; jobs: number; outfits: number } {
    return {
      count: stringToNumber($('.LabelV:contains("Hirelings:")').next().text()),
      jobs: stringToNumber(
        $('.LabelV:contains("Hireling Jobs:")').next().text(),
      ),
      outfits: stringToNumber(
        $('.LabelV:contains("Hireling Outfits:")').next().text(),
      ),
    }
  }

  bossPoints($: CheerioAPI): number {
    return stringToNumber(
      $('.LabelV:contains("Boss Points:")').next().text(),
    )
  }

  huntingTaskPoints($: CheerioAPI): number {
    return stringToNumber(
      $('.LabelV:contains("Hunting Task Points:")').next().text(),
    )
  }

  featuredItems($: CheerioAPI): string[] {
    const itemImages = $('.AuctionItemsViewBox > .CVIcon')
    const itemArray: string[] = []
    itemImages.each((_, element) => {
      const [itemImg] = $('img', element).toArray()
      if (!itemImg) return
      const [tierImg] = $('.ObjectTier img', element).toArray()
      let tierNumber = 0
      if (tierImg) {
        const src = $(tierImg).attr('src') ?? ''
        const [, tier] = src.split('/tiers/')
        const foundTier = findNumber(tier ?? '')
        if (foundTier > 0) tierNumber = foundTier / 10
      }
      const src = $(itemImg).attr('src') ?? ''
      const [, rest] = src.split('/objects/')
      const [itemId] = (rest ?? '').split('.')
      itemArray.push(String(+itemId + tierNumber))
    })
    return itemArray
  }

  /**
   * Completed quest line names from the auction page, as storage slugs (same as TibiaWiki quest
   * `slug` from `achievementSlugForStorage`).
   */
  completedQuestLines($: CheerioAPI): string[] {
    const questSet = new Set<string>()
    $('#CompletedQuestLines .TableContentContainer tbody td').each((i, el) => {
      if (!filterListTableEl($, i, el as Element)) return
      const trimmed = trimAchievementStr($(el).text())
      if (!trimmed) return
      questSet.add(achievementSlugForStorage(trimmed))
    })
    return [...questSet].sort()
  }

  imbuements($: CheerioAPI): string[] {
    const imbuementElements = $('#Imbuements .TableContentContainer tbody td')
    const list: string[] = []
    imbuementElements
      .filter((i, el) => filterListTableEl($, i, el as Element))
      .each((_, element) => {
        list.push($(element).text().trim().toLowerCase())
      })
    return list.sort()
  }

  allAchievements($: CheerioAPI): string[] {
    const achievementsElement = $(
      '#Achievements .TableContentContainer tbody td',
    )
    const list: string[] = []
    achievementsElement
      .filter((i, el) => filterListTableEl($, i, el as Element))
      .each((_, element) => {
        list.push($(element).text().trim())
      })
    return list
  }

  gemCount($: CheerioAPI): {
    lesser: number
    regular: number
    greater: number
  } {
    const gems = $('#RevealedGems .Gem')
    let lesser = 0
    let regular = 0
    let greater = 0
    gems.each((_, element) => {
      const title = $(element).attr('title')
      if (!title) return
      if (title.includes('Greater')) greater += 1
      else if (title.includes('Lesser')) lesser += 1
      else regular += 1
    })
    return { lesser, regular, greater }
  }

  greaterGems($: CheerioAPI): string[] {
    const gems = $(
      '#RevealedGems td:nth-child(2) .ModEffectRow .ModIconCharBazaarSupremeMod + span',
    )
    const greaterGemList = new Set<string>()
    gems.each((_, element) => {
      const el = $(element)
      let detail = el.children().eq(2).text()
      if (detail) detail = ` (${detail})`
      greaterGemList.add(`${el.children().eq(0).text()}${detail}`)
    })
    return [...greaterGemList].sort()
  }

  bestiary($: CheerioAPI): BestiaryProgress {
    const entries: BestiaryProgress['entries'] = []
    $('#BestiaryProgress table.TableContent tr').each((_, tr) => {
      const $tr = $(tr as Element)
      if ($tr.hasClass('LabelH')) return
      if ($tr.find('.IndicateMoreEntriesText').length) return
      const tds = $tr.find('> td')
      if (tds.length < 4) return
      const tibiaStep = +$(tds[0]).text().trim()
      if (!Number.isInteger(tibiaStep) || tibiaStep < 0 || tibiaStep > 4) return
      const step = tibiaStep as BestiaryStep
      const kills = parseBazaarKillsCell($(tds[1]).text())
      const name = $(tds[2]).text().trim()
      const masterySrc = $(tds[3]).find('img').attr('src') ?? ''
      const masteryUnlocked = masterySrc.includes('icon_yes')
      if (!name) return
      entries.push({
        slug: bestiarySlugForAuctionName(name),
        step,
        kills,
        masteryUnlocked,
      })
    })
    return { entries }
  }

  bosstiary($: CheerioAPI): BosstiaryProgress {
    const entries: BosstiaryProgress['entries'] = []
    $('#BosstiaryProgress table.TableContent tr').each((_, tr) => {
      const $tr = $(tr as Element)
      if ($tr.hasClass('LabelH')) return
      if ($tr.find('.IndicateMoreEntriesText').length) return
      const tds = $tr.find('> td')
      if (tds.length < 3) return
      const raw = +$(tds[0]).text().trim()
      if (!Number.isInteger(raw) || raw < 0 || raw > 4) return
      const step = (raw > 3 ? 3 : raw) as BosstiaryStep
      const kills = parseBazaarKillsCell($(tds[1]).text())
      const name = $(tds[2]).text().trim()
      if (!name) return
      entries.push({ slug: bosstiarySlugForAuctionName(name), step, kills })
    })
    return { entries }
  }

  boxSectionLastIndex(id: string, $: CheerioAPI): number {
    const lastPageLink = $(`#${id} .TableContent tbody .PageLink:last-child a`)
    let lastIndex = 1
    lastPageLink.each((_, element) => {
      const href = $(element).attr('href') as string
      const [, lastPageIndex] = href.split('&currentpage=')
      lastIndex = +lastPageIndex
    })
    return lastIndex
  }

  /** Store / outfit / mount lists embedded in the main auction HTML (page 1 of each section). */
  parseExtrasFromEmbeddedPages($: CheerioAPI): {
    storeItems: { itemKey: string; amount: number }[]
    characterItems: { itemKey: string; amount: number }[]
    outfits: Outfit[]
    storeOutfits: Outfit[]
    mounts: string[]
    storeMounts: string[]
  } {
    return {
      storeItems: parseStoreItemsFromHtml(
        $(`#StoreItemSummary .TableContent tbody .BlockPage`).html() ?? '',
      ),
      characterItems: parseCharacterItemsFromHtml(
        $(`#ItemSummary .TableContent tbody .BlockPage`).html() ?? '',
      ),
      outfits: parseOutfitsFromHtml(
        $(`#Outfits .TableContent tbody .BlockPage`).html() ?? '',
      ),
      storeOutfits: parseOutfitsFromHtml(
        $(`#StoreOutfits .TableContent tbody .BlockPage`).html() ?? '',
      ),
      mounts: parseMountsFromHtml(
        $(`#Mounts .TableContent tbody .BlockPage`).html() ?? '',
      ),
      storeMounts: parseMountsFromHtml(
        $(`#StoreMounts .TableContent tbody .BlockPage`).html() ?? '',
      ),
    }
  }

  async collectPagedExtras(
    auctionId: number,
    $: CheerioAPI,
    requestDelay: number,
    characterTradeSubtopic: CharacterTradeSubtopic,
  ): Promise<{
    storeItems: { itemKey: string; amount: number }[]
    characterItems: { itemKey: string; amount: number }[]
    outfits: Outfit[]
    storeOutfits: Outfit[]
    mounts: string[]
    storeMounts: string[]
  }> {
    const embedded = this.parseExtrasFromEmbeddedPages($)
    const lastIndexes = {
      storeItems: this.boxSectionLastIndex('StoreItemSummary', $),
      characterItems: this.boxSectionLastIndex('ItemSummary', $),
      mounts: this.boxSectionLastIndex('Mounts', $),
      storeMounts: this.boxSectionLastIndex('StoreMounts', $),
      outfits: this.boxSectionLastIndex('Outfits', $),
      storeOutfits: this.boxSectionLastIndex('StoreOutfits', $),
    }

    const fetchPage = async (pageIndex: number, type: RequestType) => {
      if (requestDelay) await sleep(requestDelay)
      return postAuctionHtml({
        auctionId,
        pageIndex,
        type,
        characterTradeSubtopic,
      })
    }

    let storeItems = embedded.storeItems
    for (let p = 2; p <= lastIndexes.storeItems; p += 1) {
      storeItems = storeItems.concat(parseStoreItemsFromHtml(await fetchPage(p, 'storeItems')))
    }

    let characterItems = embedded.characterItems
    for (let p = 2; p <= lastIndexes.characterItems; p += 1) {
      characterItems = characterItems.concat(
        parseCharacterItemsFromHtml(await fetchPage(p, 'items')),
      )
    }

    let outfits = embedded.outfits
    for (let p = 2; p <= lastIndexes.outfits; p += 1) {
      outfits = outfits.concat(parseOutfitsFromHtml(await fetchPage(p, 'outfits')))
    }

    let storeOutfits = embedded.storeOutfits
    for (let p = 2; p <= lastIndexes.storeOutfits; p += 1) {
      storeOutfits = storeOutfits.concat(
        parseOutfitsFromHtml(await fetchPage(p, 'storeOutfits')),
      )
    }

    let mounts = embedded.mounts
    for (let p = 2; p <= lastIndexes.mounts; p += 1) {
      mounts = mounts.concat(parseMountsFromHtml(await fetchPage(p, 'mounts')))
    }

    let storeMounts = embedded.storeMounts
    for (let p = 2; p <= lastIndexes.storeMounts; p += 1) {
      storeMounts = storeMounts.concat(
        parseMountsFromHtml(await fetchPage(p, 'storeMounts')),
      )
    }

    return { storeItems, characterItems, outfits, storeOutfits, mounts, storeMounts }
  }

  /**
   * Full parse for both ongoing and ended listings. Some implementations skip a full scrape when
   * `.MyMaxBidLabel` is present (auction still open for bids); we always scrape and rely on
   * `auctionEnd` vs wall clock for “finished” in the DB/UI.
   */
  async parseAuctionPage(
    html: string,
    options: {
      requestDelay?: number
      skipPagedExtras?: boolean
      characterTradeSubtopic?: CharacterTradeSubtopic
    } = {},
  ): Promise<ParsedBazaarAuction> {
    const $ = cheerio.load(html)
    const requestDelay = options.requestDelay ?? 1500
    const characterTradeSubtopic =
      options.characterTradeSubtopic ?? CHARACTER_TRADE_SUBTOPIC_CURRENT

    if (this.maintenanceCheck($)) throw new Error('Tibia is in maintenance')
    if (this.errorCheck($)) throw new Error('Auction not found')

    const auctionId = this.id($)
    const header = this.headerParts($)
    const achList = this.allAchievements($)
    const wiki = getPublicWikiCatalog()
    const achievements = dedupeCompendiumAchievementIds(
      achList
        .map((title) => resolveAchievementIdForAuctionTitle(wiki, title))
        .filter((id): id is string => Boolean(id)),
    )
    const extras = options.skipPagedExtras
      ? this.parseExtrasFromEmbeddedPages($)
      : await this.collectPagedExtras(
          auctionId,
          $,
          requestDelay,
          characterTradeSubtopic,
        )

    return {
      auctionId,
      nickname: this.nickname($),
      auctionEnd: this.auctionEnd($),
      bidValue: this.bidValue($),
      hasBeenBidded: this.hasBeenBidded($),
      outfit: this.outfitFromAuctionGif($),
      world: this.world($),
      vocationName: header.vocation,
      sex: header.sex,
      level: header.level,
      achievementPoints: this.achievementPoints($),
      bossPoints: this.bossPoints($),
      huntingTaskPoints: this.huntingTaskPoints($),
      skills: this.skills($),
      achievements,
      charmExpansion: this.charmExpansion($),
      charmPointsTotal: this.allCharmPoints($),
      hirelings: this.hirelings($),
      huntingSlot: this.huntingSlot($),
      preySlot: this.preySlot($),
      animusMasteries: this.animusMasteries($),
      imbuements: this.imbuements($),
      quests: this.completedQuestLines($),
      featuredItems: this.featuredItems($),
      items: extras.characterItems,
      gems: this.gemCount($),
      greaterGems: this.greaterGems($),
      bestiary: this.bestiary($),
      bosstiary: this.bosstiary($),
      ...extras,
    }
  }
}

/**
 * Parse a stored Tibia GET response (same path as {@link fetchAndParseBazaarAuction} without the fetch).
 * @param options.skipPagedExtras When true, only lists embedded in `html` are used (no POST pagination).
 *   Use for fixtures and tests; production scrapes should omit this so extra store outfit/mount pages are fetched.
 */
export async function parseBazaarAuctionPage(
  html: string,
  options?: {
    requestDelay?: number
    skipPagedExtras?: boolean
    characterTradeSubtopic?: CharacterTradeSubtopic
  },
): Promise<ParsedBazaarAuction> {
  const parser = new AuctionHtmlParser()
  return parser.parseAuctionPage(html, options)
}

export async function fetchAndParseBazaarAuction(
  auctionId: number,
  options?: {
    requestDelay?: number
    characterTradeSubtopic?: CharacterTradeSubtopic
  },
): Promise<ParsedBazaarAuction> {
  const html = await getAuctionHtml(auctionId, {
    characterTradeSubtopic: options?.characterTradeSubtopic,
  })
  return parseBazaarAuctionPage(html, options)
}
