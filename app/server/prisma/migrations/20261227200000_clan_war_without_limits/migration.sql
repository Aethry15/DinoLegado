-- A war no longer limits how many Dinoz take part in it, nor their level.
ALTER TABLE "ClanWar" DROP COLUMN "quota", DROP COLUMN "attackerLimit", DROP COLUMN "defenderLimit";
