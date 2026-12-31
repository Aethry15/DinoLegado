-- A Dinoz rests after each assault instead of saving assaults up.
ALTER TABLE "ClanWarDinoz" DROP COLUMN "assaults",
DROP COLUMN "assaultsSince",
ADD COLUMN "restsUntil" TIMESTAMPTZ(3);
