-- elephantmq: rename queue `bazaar` → `tibia_official` (Tibia.com HTML worker).
-- Uses schema `public` (default ELEPHANTMQ_SCHEMA). For a non-public EMQ schema, run equivalent UPDATE
-- against that schema or align ELEPHANTMQ_SCHEMA before deploy.

DO $$
BEGIN
  IF to_regclass('public.emq_queues') IS NULL THEN
    RAISE NOTICE '0010_rename_emq_bazaar_queue_to_tibia_official: skip (public.emq_queues missing)';
    RETURN;
  END IF;

  UPDATE public.emq_queues
  SET name = 'tibia_official'
  WHERE name = 'bazaar';
END $$;
