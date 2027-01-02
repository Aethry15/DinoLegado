-- Spells of the castles: those in force or waiting, and what was cast on the last day.
ALTER TABLE "ClanWarCastle" ADD COLUMN "spells" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "spellDay" INTEGER,
ADD COLUMN "daySpells" TEXT[] DEFAULT ARRAY[]::TEXT[];
