-- elephantmq: reset repeatable scheduling + `bazaar_parse` job ids
--
-- 1) Drops all `bazaar_parse` rows on queue `bazaar` so legacy `bazaar_parse:<subtopic>:<auctionId>`
--    IDs cannot collide with unified `bazaar_parse:<auctionId>` (polls re-enqueue as needed).
-- 2) Removes `repeat:*` jobs, scheduler rows, and per-queue deduplication rows for worker queues that
--    use JobScheduler (same scope as legacy emq-bootstrap / repair script).
--
-- Executes only when `public.emq_queues` exists: on a fresh DB, drizzle runs before `emq-bootstrap`,
-- so this block no-ops once; afterward elephantmq migrate creates tables with no stale rows.
--
-- Uses schema `public` (default ELEPHANTMQ_SCHEMA). For a non-public EMQ schema, run equivalent deletes
-- against that schema or align ELEPHANTMQ_SCHEMA with these tables before relying on rollbacks.

--> statement-breakpoint

DO $$
BEGIN
  IF to_regclass('public.emq_queues') IS NULL THEN
    RAISE NOTICE '0009_emq_repeat_schedulers_and_bazaar_parse_job_id: skip (public.emq_queues missing)';
  ELSE
    DELETE FROM public.emq_jobs AS j
      USING public.emq_queues AS q
     WHERE j.queue_id = q.id
       AND q.name = 'bazaar'
       AND j.name = 'bazaar_parse';

    DELETE FROM public.emq_jobs AS j
      USING public.emq_queues AS q
     WHERE j.queue_id = q.id
       AND q.name IN ('bazaar', 'aggregation', 'tibia_data', 'tibia_wiki')
       AND j.job_id LIKE 'repeat:%';

    DELETE FROM public.emq_job_schedulers AS js
      USING public.emq_queues AS q
     WHERE js.queue_id = q.id
       AND q.name IN ('bazaar', 'aggregation', 'tibia_data', 'tibia_wiki');

    DELETE FROM public.emq_deduplication AS d
      USING public.emq_queues AS q
     WHERE d.queue_id = q.id
       AND q.name IN ('bazaar', 'aggregation', 'tibia_data', 'tibia_wiki');
  END IF;
END
$$;
