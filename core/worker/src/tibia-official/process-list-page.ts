import type { Queue } from 'elephantmq'
import type { AuctionListBlock } from '@tibia-true-face/tibia-official'
import { auctionIdsNotYetInDb, auctionIdsWithLegacyItemsJson, updateAuctionsFromListBlocks } from '@tibia-true-face/db'
import {
  enqueueBazaarParseJobsInChunks,
  type BazaarListPageJobPayload,
} from '@tibia-true-face/emq-enqueue'
import type { WorkerJobContext } from '../emq/context'
import { payloadsForAuctionIds } from './enqueue-parse-jobs'

export async function processAuctionListPageBlocks(
  ctx: WorkerJobContext,
  tibiaOfficialQueue: Queue,
  blocks: AuctionListBlock[],
  payload: BazaarListPageJobPayload,
): Promise<{ parseEnqueued: number }> {
  await updateAuctionsFromListBlocks(ctx.db, blocks)
  const pageIds = [...new Set(blocks.map((b) => b.id))]
  const [newAuctionIds, legacyItemAuctionIds] = await Promise.all([
    auctionIdsNotYetInDb(ctx.db, pageIds),
    auctionIdsWithLegacyItemsJson(ctx.db, pageIds),
  ])
  const auctionIds = [...new Set([...newAuctionIds, ...legacyItemAuctionIds])]
  console.log(
    `[bazaar] list page ${String(payload.pageIndex)}/${String(payload.lastPageIndex)} blocks=${String(blocks.length)} new=${String(newAuctionIds.length)} legacy_items=${String(legacyItemAuctionIds.length)}`,
  )
  if (auctionIds.length === 0) {
    return { parseEnqueued: 0 }
  }
  const payloads = payloadsForAuctionIds(
    auctionIds,
    payload.characterTradeSubtopic,
  )
  await enqueueBazaarParseJobsInChunks(
    tibiaOfficialQueue,
    payloads,
    ctx.config.bazaar.flowProducer.bulkChunkSize,
  )
  return { parseEnqueued: auctionIds.length }
}
