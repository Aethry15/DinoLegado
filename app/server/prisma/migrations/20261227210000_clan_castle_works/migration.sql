-- Works of the clan castles: the finished ones, one entry for each level, and the one under way.
ALTER TABLE "ClanWarCastle" ADD COLUMN "works" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "work" VARCHAR(16),
ADD COLUMN "workReadyAt" TIMESTAMPTZ(3);
