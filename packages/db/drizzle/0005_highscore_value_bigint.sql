-- Experience and other highscore metrics can exceed PostgreSQL integer range.
ALTER TABLE "highscore" ALTER COLUMN "value" SET DATA TYPE bigint;
