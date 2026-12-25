CREATE TABLE "DojoFixture" (
 id SERIAL PRIMARY KEY, "tournamentId" UUID NOT NULL, step INT NOT NULL CHECK(step IN (0,1,2,10,11,12,13,14)),
 pool INT NOT NULL, slot INT NOT NULL, "startAt" TIMESTAMPTZ NOT NULL,
 "leftId" UUID, "rightId" UUID, "closed" BOOLEAN NOT NULL DEFAULT FALSE,
 "resolved" BOOLEAN NOT NULL DEFAULT FALSE, "leftWon" BOOLEAN,
 UNIQUE ("tournamentId", step, pool, slot)
);
CREATE TABLE "DojoBet" (
 "userId" UUID NOT NULL, "tournamentId" UUID NOT NULL, step INT NOT NULL,
 "matchId" INT NOT NULL REFERENCES "DojoFixture"(id), "pickLeft" BOOLEAN NOT NULL,
 "leftName" TEXT NOT NULL, "rightName" TEXT NOT NULL, "eggRank" TEXT,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP, "claimedAt" TIMESTAMPTZ,
 "refunded" BOOLEAN NOT NULL DEFAULT FALSE, amount INT NOT NULL CHECK(amount=5000),
 PRIMARY KEY ("userId","tournamentId",step)
);
CREATE INDEX "DojoBet_matchId_idx" ON "DojoBet" ("matchId");
