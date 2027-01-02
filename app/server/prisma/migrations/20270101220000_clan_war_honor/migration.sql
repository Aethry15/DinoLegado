-- The war goes by the rules of the original mana wars: honor, the King's offering, loot only when a castle falls and
-- ruins that stay until the clan pays for them. There are no alliances.
DROP TABLE "ClanWarAlliance";
ALTER TABLE "ClanWarTurnout" DROP COLUMN "repairedClanId";

ALTER TABLE "ClanWarCastle" DROP COLUMN "savedMana";
ALTER TABLE "ClanWarCastle" RENAME COLUMN "recipeDay" TO "offeringDay";
ALTER TABLE "ClanWarCastle" ADD COLUMN "missedOfferings" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ClanWarCastle" ADD COLUMN "honor" INTEGER NOT NULL DEFAULT 100;
ALTER TABLE "ClanWarCastle" ADD COLUMN "ruinedAt" TIMESTAMPTZ(3);

ALTER TABLE "ClanWar" ADD COLUMN "honorCost" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ClanWar" ADD COLUMN "honorPrize" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ClanWar" ADD COLUMN "attackerLoot" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "ClanWar" ADD COLUMN "defenderLoot" DOUBLE PRECISION NOT NULL DEFAULT 0;
