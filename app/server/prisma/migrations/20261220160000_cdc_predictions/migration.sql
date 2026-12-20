CREATE TABLE "ClanChampionshipPrediction" (
    "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    "championshipId" INTEGER NOT NULL,
    "round" INTEGER NOT NULL,
    "slot" INTEGER NOT NULL,
    "pickedClanId" INTEGER NOT NULL,
    "leftName" TEXT NOT NULL,
    "rightName" TEXT NOT NULL,
    "eggRank" VARCHAR(3) CHECK ("eggRank" IN ('F','E','D','C','B','A','S','SS','SSS')),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimedAt" TIMESTAMPTZ(3),
    PRIMARY KEY ("userId","championshipId","round"),
    FOREIGN KEY ("championshipId","round","slot") REFERENCES "ClanChampionshipMatch"("championshipId","round","slot") ON DELETE CASCADE ON UPDATE RESTRICT
);

CREATE INDEX "ClanChampionshipPrediction_championshipId_round_slot_idx"
    ON "ClanChampionshipPrediction" ("championshipId","round","slot");
