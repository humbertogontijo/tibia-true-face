import * as cheerio from 'cheerio'
import type { Element } from 'domhandler'
import { parseBazaarMountTradeGifUrl, parseBazaarOutfitTradeGifUrl } from '@tibia-true-face/shared'

const itemQuantityRegex = /^[0-9]+(,[0-9]+)*x /

function stringToNumber(text: string): number {
  return +text.replace(/,/g, '')
}

function parseTierFromCvIcon($: cheerio.CheerioAPI, element: Element): number {
  const tierImg = $(element).find('.ObjectTier img').toArray()[0]
  if (!tierImg) return 0
  const src = $(tierImg).attr('src') ?? ''
  const [, tier] = src.split('/tiers/')
  const foundTier = stringToNumber(tier ?? '')
  return foundTier > 0 ? foundTier / 10 : 0
}

function parseCharacterTradeObjectKeyFromCvIcon(
  $: cheerio.CheerioAPI,
  element: Element,
): string | null {
  const itemImg = $(element).find('img').toArray()[0]
  if (!itemImg) return null
  const tierNumber = parseTierFromCvIcon($, element)
  const src = $(itemImg).attr('src') ?? ''
  const [, rest] = src.split('/objects/')
  const [itemId] = (rest ?? '').split('.')
  if (!itemId || !/^\d+$/.test(itemId)) return null
  return String(+itemId + tierNumber)
}

function parseTradeItemAmountFromCvIcon($: cheerio.CheerioAPI, element: Element): number {
  const objectAmount = $(element).find('.ObjectAmount').first().text().trim()
  if (objectAmount) {
    const n = stringToNumber(objectAmount)
    if (Number.isFinite(n) && n > 0) return n
  }
  const title = element.attribs.title ?? ''
  let amount = 1
  title.replace(itemQuantityRegex, (match) => {
    const [stringAmount] = match.split('x')
    if (stringAmount) amount = stringToNumber(stringAmount)
    return ''
  })
  return amount
}

function parseTradeItemFromCvIcon(
  $: cheerio.CheerioAPI,
  element: Element,
): { itemKey: string; amount: number } | null {
  const itemKey = parseCharacterTradeObjectKeyFromCvIcon($, element)
  if (!itemKey) return null
  return { itemKey, amount: parseTradeItemAmountFromCvIcon($, element) }
}

/** Client object ids from Tibia bazaar Item Summary pages (includes tier suffix + stack size). */
export function parseCharacterItemsFromHtml(content: string): {
  itemKey: string
  amount: number
}[] {
  const $ = cheerio.load(content)
  const itemArray: { itemKey: string; amount: number }[] = []
  $('.CVIcon').each((_, element) => {
    const row = parseTradeItemFromCvIcon($, element)
    if (row) itemArray.push(row)
  })
  return itemArray
}

export function parseOutfitsFromHtml(content: string): {
  lookTypeId: string
  type: number
}[] {
  const $ = cheerio.load(content)
  const icons = $('.CVIcon')
  const outfits: { lookTypeId: string; type: number }[] = []
  icons.each((_, element) => {
    const src = $(element).find('img').attr('src') ?? ''
    const parsed = parseBazaarOutfitTradeGifUrl(src)
    if (parsed) outfits.push(parsed)
  })
  return outfits
}

export function parseMountsFromHtml(content: string): string[] {
  const $ = cheerio.load(content)
  const mounts: string[] = []
  $('.CVIcon').each((_, element) => {
    const src = $(element).find('img').attr('src') ?? ''
    const id = parseBazaarMountTradeGifUrl(src)
    if (id != null) mounts.push(id)
  })
  return mounts
}

export function parseStoreItemsFromHtml(content: string): {
  itemKey: string
  amount: number
}[] {
  const $ = cheerio.load(content)
  const items: { itemKey: string; amount: number }[] = []
  $('.CVIcon').each((_, element) => {
    const row = parseTradeItemFromCvIcon($, element)
    if (row) items.push(row)
  })
  return items
}
