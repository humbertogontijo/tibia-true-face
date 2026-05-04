import * as cheerio from 'cheerio'
import { parseBazaarMountTradeGifUrl, parseBazaarOutfitTradeGifUrl } from '@tibia-true-face/shared'

const itemQuantityRegex = /^[0-9]+(,[0-9]+)*x /

function stringToNumber(text: string): number {
  return +text.replace(/,/g, '')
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
  name: string
  amount: number
}[] {
  const $ = cheerio.load(content)
  const items: { name: string; amount: number }[] = []
  $('.CVIcon').each((_, element) => {
    const title = element.attribs.title
    if (!title) return
    let amount = 1
    const raw = title.replace(itemQuantityRegex, (match) => {
      const [stringAmount] = match.split('x')
      if (stringAmount) amount = stringToNumber(stringAmount)
      return ''
    })
    const [itemName] = raw.split('\n')
    if (itemName?.trim()) {
      items.push({ name: itemName.trim(), amount })
    }
  })
  return items
}
