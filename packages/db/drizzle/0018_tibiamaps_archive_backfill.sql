-- Marker migration: historical boss kill-stats come from the archived tibiamaps dump
-- https://github.com/tibiamaps/tibia-kill-stats-from-2022-08-23-to-2025-12-04
-- (2022-08-23 → 2025-12-04). The one-time elephantmq job
-- `bazaar_kill_statistics_archive` performs the ingest; progress/completion flags
-- live in `auction_worker_state` under:
--   boss:tibiamaps-archive-backfill:complete
--   boss:tibiamaps-archive-backfill:worlds
SELECT 1;
