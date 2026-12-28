BEGIN;
-- Only self-service nickname changes start the cooldown. Existing names remain eligible.
ALTER TABLE "User" ADD COLUMN "nicknameChangedAt" TIMESTAMPTZ(3);
COMMIT;
