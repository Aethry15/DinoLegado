-- Existing championships keep their original free predictions, even mid-round.
ALTER TABLE "ClanChampionship"
 ADD COLUMN "predictionCost" INT NOT NULL DEFAULT 0 CHECK ("predictionCost" IN (0,5000)),
 ADD COLUMN "predictionPool" INT NOT NULL DEFAULT 0 CHECK ("predictionPool" >= 0);
ALTER TABLE "ClanChampionshipPrediction" ADD COLUMN "amount" INT NOT NULL DEFAULT 0 CHECK ("amount" IN (0,5000));
