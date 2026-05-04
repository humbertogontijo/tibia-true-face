-- Materialized global point statistics (worker rebuild). character_id / run_id reference
-- the same merge as profile: auction + character_data (see pointStatsRebuild).

CREATE TABLE point_stats_run (
  id bigserial PRIMARY KEY,
  finished_at timestamptz NOT NULL DEFAULT now(),
  cohort_count integer NOT NULL
);

CREATE TABLE character_point_stats (
  run_id bigint NOT NULL REFERENCES point_stats_run (id) ON DELETE CASCADE,
  character_id bigint NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  world_merged text,
  vocation_merged text,
  achievement_merged integer,
  hunting_merged integer,
  charm_merged integer,
  boss_merged integer,
  animus_merged integer,
  gems_merged integer,
  achievement_share real,
  hunting_share real,
  charm_share real,
  boss_share real,
  animus_share real,
  gems_share real,
  achievement_tier text,
  hunting_tier text,
  charm_tier text,
  boss_tier text,
  animus_tier text,
  gems_tier text,
  PRIMARY KEY (run_id, character_id)
);

CREATE INDEX character_point_stats_run_world_achievement_idx ON character_point_stats (
  run_id,
  world_merged,
  achievement_merged DESC NULLS LAST
);

CREATE INDEX character_point_stats_run_world_hunting_idx ON character_point_stats (
  run_id,
  world_merged,
  hunting_merged DESC NULLS LAST
);

CREATE INDEX character_point_stats_run_world_charm_idx ON character_point_stats (
  run_id,
  world_merged,
  charm_merged DESC NULLS LAST
);

CREATE INDEX character_point_stats_run_world_boss_idx ON character_point_stats (
  run_id,
  world_merged,
  boss_merged DESC NULLS LAST
);

CREATE INDEX character_point_stats_run_world_animus_idx ON character_point_stats (
  run_id,
  world_merged,
  animus_merged DESC NULLS LAST
);

CREATE INDEX character_point_stats_run_world_gems_idx ON character_point_stats (
  run_id,
  world_merged,
  gems_merged DESC NULLS LAST
);

CREATE TABLE point_stats_global (
  run_id bigint NOT NULL REFERENCES point_stats_run (id) ON DELETE CASCADE,
  stat text NOT NULL,
  n_non_null integer NOT NULL,
  min_val integer,
  max_val integer,
  p25 double precision,
  p50 double precision,
  p75 double precision,
  p90 double precision,
  PRIMARY KEY (run_id, stat)
);

CREATE TABLE point_stats_histogram (
  run_id bigint NOT NULL REFERENCES point_stats_run (id) ON DELETE CASCADE,
  stat text NOT NULL,
  bucket_index smallint NOT NULL,
  bucket_lo integer,
  bucket_hi integer,
  count integer NOT NULL,
  PRIMARY KEY (run_id, stat, bucket_index)
);

CREATE TABLE point_stats_leader (
  run_id bigint NOT NULL REFERENCES point_stats_run (id) ON DELETE CASCADE,
  stat text NOT NULL,
  rank integer NOT NULL,
  character_id bigint NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
  value integer,
  PRIMARY KEY (run_id, stat, rank)
);

CREATE INDEX point_stats_leader_character_idx ON point_stats_leader (character_id);
