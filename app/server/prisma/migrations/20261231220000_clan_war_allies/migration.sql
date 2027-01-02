-- Alliances between clans, and the days each player takes part in a war.
ALTER TABLE "ClanWarSeason" ADD COLUMN "settledDay" INTEGER;

CREATE TABLE "ClanWarAlliance" (
    "id" SERIAL NOT NULL,
    "seasonId" INTEGER NOT NULL,
    "askingClanId" INTEGER NOT NULL,
    "askedClanId" INTEGER NOT NULL,
    "acceptedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClanWarAlliance_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ClanWarTurnout" (
    "seasonId" INTEGER NOT NULL,
    "day" INTEGER NOT NULL,
    "userId" UUID NOT NULL,
    "clanId" INTEGER NOT NULL,
    "repairedClanId" INTEGER,

    CONSTRAINT "ClanWarTurnout_pkey" PRIMARY KEY ("seasonId","day","userId")
);

CREATE UNIQUE INDEX "ClanWarAlliance_seasonId_askingClanId_askedClanId_key" ON "ClanWarAlliance"("seasonId", "askingClanId", "askedClanId");
CREATE INDEX "ClanWarAlliance_askingClanId_idx" ON "ClanWarAlliance"("askingClanId");
CREATE INDEX "ClanWarAlliance_askedClanId_idx" ON "ClanWarAlliance"("askedClanId");
CREATE INDEX "ClanWarTurnout_seasonId_clanId_day_idx" ON "ClanWarTurnout"("seasonId", "clanId", "day");
CREATE INDEX "ClanWarTurnout_userId_idx" ON "ClanWarTurnout"("userId");
CREATE INDEX "ClanWarTurnout_clanId_idx" ON "ClanWarTurnout"("clanId");

ALTER TABLE "ClanWarAlliance" ADD CONSTRAINT "ClanWarAlliance_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "ClanWarSeason"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ClanWarAlliance" ADD CONSTRAINT "ClanWarAlliance_askingClanId_fkey" FOREIGN KEY ("askingClanId") REFERENCES "Clan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ClanWarAlliance" ADD CONSTRAINT "ClanWarAlliance_askedClanId_fkey" FOREIGN KEY ("askedClanId") REFERENCES "Clan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ClanWarTurnout" ADD CONSTRAINT "ClanWarTurnout_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "ClanWarSeason"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ClanWarTurnout" ADD CONSTRAINT "ClanWarTurnout_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ClanWarTurnout" ADD CONSTRAINT "ClanWarTurnout_clanId_fkey" FOREIGN KEY ("clanId") REFERENCES "Clan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
