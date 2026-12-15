-- Run exactly once when the campaign opens. A repeat must fail, never expand the roster.
BEGIN;
CREATE TABLE "HundredAccountsGift" (
 "userId" uuid PRIMARY KEY REFERENCES "User"(id) ON DELETE CASCADE,
 "claimedAt" timestamptz
);
INSERT INTO "HundredAccountsGift" ("userId") SELECT id FROM "User";
COMMIT;