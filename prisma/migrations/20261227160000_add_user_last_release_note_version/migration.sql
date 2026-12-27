-- AlterTable
ALTER TABLE "public"."users" ADD COLUMN     "last_release_note_version" TEXT;


-- Existing users have already had 1.18.5 announced (org channels), so mark
-- them as on it: the next release note is the first one they get by DM.
-- Users created later start NULL and are seeded silently at the next boot.
UPDATE "public"."users" SET "last_release_note_version" = '1.18.5';
