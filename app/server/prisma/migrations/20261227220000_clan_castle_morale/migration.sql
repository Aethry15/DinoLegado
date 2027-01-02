-- Morale of the castles' defenders and the heroic action each assault met.
ALTER TABLE "ClanWarCastle" ADD COLUMN "morale" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ClanWarAssault" ADD COLUMN "heroic" VARCHAR(16);
