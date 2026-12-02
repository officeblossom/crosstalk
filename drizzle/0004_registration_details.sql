ALTER TABLE "registrations" ADD COLUMN IF NOT EXISTS "email" text NOT NULL DEFAULT '';
ALTER TABLE "registrations" ADD COLUMN IF NOT EXISTS "talk_level" integer;
ALTER TABLE "registrations" ADD COLUMN IF NOT EXISTS "song_request" text NOT NULL DEFAULT '';
