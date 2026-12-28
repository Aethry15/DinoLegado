-- Clan war: castles besieged for their mana, with a single ranking.
-- CreateEnum
CREATE TYPE "ClanWarSide" AS ENUM ('attacker', 'defender');

-- CreateTable
CREATE TABLE "ClanWarSeason" (
    "id" SERIAL NOT NULL,
    "startAt" TIMESTAMPTZ(3) NOT NULL,
    "finishedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClanWarSeason_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClanWarCastle" (
    "id" SERIAL NOT NULL,
    "seasonId" INTEGER NOT NULL,
    "clanId" INTEGER NOT NULL,
    "placeId" INTEGER NOT NULL,
    "life" INTEGER NOT NULL,
    "maxLife" INTEGER NOT NULL,
    "castleMana" DOUBLE PRECISION NOT NULL,
    "savedMana" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "settledAt" TIMESTAMPTZ(3) NOT NULL,
    "rebuildAt" TIMESTAMPTZ(3),
    "protectedUntil" TIMESTAMPTZ(3),
    "recipeDay" INTEGER,
    "finalRank" INTEGER,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClanWarCastle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClanWarGuard" (
    "dinozId" INTEGER NOT NULL,
    "castleId" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "ClanWarGuard_pkey" PRIMARY KEY ("dinozId")
);

-- CreateTable
CREATE TABLE "ClanWar" (
    "id" SERIAL NOT NULL,
    "seasonId" INTEGER NOT NULL,
    "attackerClanId" INTEGER NOT NULL,
    "defenderClanId" INTEGER NOT NULL,
    "quota" INTEGER NOT NULL,
    "attackerLimit" INTEGER NOT NULL,
    "defenderLimit" INTEGER NOT NULL,
    "attackerFound" BOOLEAN NOT NULL DEFAULT false,
    "defenderFound" BOOLEAN NOT NULL DEFAULT false,
    "startAt" TIMESTAMPTZ(3) NOT NULL,
    "endAt" TIMESTAMPTZ(3) NOT NULL,
    "finishedAt" TIMESTAMPTZ(3),
    "result" VARCHAR(16),

    CONSTRAINT "ClanWar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClanWarDinoz" (
    "warId" INTEGER NOT NULL,
    "dinozId" INTEGER NOT NULL,
    "userId" UUID NOT NULL,
    "side" "ClanWarSide" NOT NULL,
    "assaults" INTEGER NOT NULL,
    "assaultsSince" TIMESTAMPTZ(3) NOT NULL,
    "fallen" BOOLEAN NOT NULL DEFAULT false,
    "attacks" INTEGER NOT NULL DEFAULT 0,
    "defences" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ClanWarDinoz_pkey" PRIMARY KEY ("warId","dinozId")
);

-- CreateTable
CREATE TABLE "ClanWarAssault" (
    "id" SERIAL NOT NULL,
    "warId" INTEGER NOT NULL,
    "side" "ClanWarSide" NOT NULL,
    "archiveId" UUID NOT NULL,
    "won" BOOLEAN NOT NULL,
    "leader" TEXT NOT NULL,
    "attackers" INTEGER NOT NULL,
    "defenders" INTEGER NOT NULL,
    "damage" INTEGER NOT NULL,
    "mana" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClanWarAssault_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ClanWarSeason_startAt_key" ON "ClanWarSeason"("startAt");

-- CreateIndex
CREATE INDEX "ClanWarCastle_clanId_idx" ON "ClanWarCastle"("clanId");

-- CreateIndex
CREATE UNIQUE INDEX "ClanWarCastle_seasonId_clanId_key" ON "ClanWarCastle"("seasonId", "clanId");

-- CreateIndex
CREATE INDEX "ClanWarGuard_castleId_position_idx" ON "ClanWarGuard"("castleId", "position");

-- CreateIndex
CREATE INDEX "ClanWar_seasonId_finishedAt_idx" ON "ClanWar"("seasonId", "finishedAt");

-- CreateIndex
CREATE INDEX "ClanWar_attackerClanId_idx" ON "ClanWar"("attackerClanId");

-- CreateIndex
CREATE INDEX "ClanWar_defenderClanId_idx" ON "ClanWar"("defenderClanId");

-- CreateIndex
CREATE INDEX "ClanWarDinoz_dinozId_idx" ON "ClanWarDinoz"("dinozId");

-- CreateIndex
CREATE UNIQUE INDEX "ClanWarAssault_archiveId_key" ON "ClanWarAssault"("archiveId");

-- CreateIndex
CREATE INDEX "ClanWarAssault_warId_id_idx" ON "ClanWarAssault"("warId", "id");

-- AddForeignKey
ALTER TABLE "ClanWarCastle" ADD CONSTRAINT "ClanWarCastle_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "ClanWarSeason"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClanWarCastle" ADD CONSTRAINT "ClanWarCastle_clanId_fkey" FOREIGN KEY ("clanId") REFERENCES "Clan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClanWarGuard" ADD CONSTRAINT "ClanWarGuard_dinozId_fkey" FOREIGN KEY ("dinozId") REFERENCES "Dinoz"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClanWarGuard" ADD CONSTRAINT "ClanWarGuard_castleId_fkey" FOREIGN KEY ("castleId") REFERENCES "ClanWarCastle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClanWar" ADD CONSTRAINT "ClanWar_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "ClanWarSeason"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClanWar" ADD CONSTRAINT "ClanWar_attackerClanId_fkey" FOREIGN KEY ("attackerClanId") REFERENCES "Clan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClanWar" ADD CONSTRAINT "ClanWar_defenderClanId_fkey" FOREIGN KEY ("defenderClanId") REFERENCES "Clan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClanWarDinoz" ADD CONSTRAINT "ClanWarDinoz_warId_fkey" FOREIGN KEY ("warId") REFERENCES "ClanWar"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClanWarDinoz" ADD CONSTRAINT "ClanWarDinoz_dinozId_fkey" FOREIGN KEY ("dinozId") REFERENCES "Dinoz"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClanWarAssault" ADD CONSTRAINT "ClanWarAssault_warId_fkey" FOREIGN KEY ("warId") REFERENCES "ClanWar"("id") ON DELETE CASCADE ON UPDATE CASCADE;

