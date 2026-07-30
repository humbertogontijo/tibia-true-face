ALTER TABLE "mini_world_change_state"
  ADD COLUMN IF NOT EXISTS "notifications" jsonb DEFAULT '[]'::jsonb NOT NULL,
  ADD COLUMN IF NOT EXISTS "max_notification_id" integer DEFAULT 0 NOT NULL,
  ADD COLUMN IF NOT EXISTS "boot_detected_at" timestamp;
