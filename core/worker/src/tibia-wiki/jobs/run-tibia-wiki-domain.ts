import type { TibiaWikiDomainId } from '@tibia-true-face/shared'
import { getPublicWikiCatalog } from '@tibia-true-face/tibia-wiki'

export async function runTibiaWikiDomainJob(args: {
  domain: TibiaWikiDomainId
}): Promise<{ domain: TibiaWikiDomainId; ok: true }> {
  const { domain } = args
  getPublicWikiCatalog()
  return { domain, ok: true as const }
}
