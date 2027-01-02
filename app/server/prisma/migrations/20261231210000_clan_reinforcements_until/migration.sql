-- The reinforcements of a castle last a day.
ALTER TABLE "ClanWarCastle" ADD COLUMN "reinforcedUntil" TIMESTAMPTZ(3);
