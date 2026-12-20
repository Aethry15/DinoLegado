-- Lo recolectado en la mina se guarda jornada tras jornada y se cobra todo junto al salir.
ALTER TABLE "dinoz_mine" ADD COLUMN "pendingGold" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "dinoz_mine" ADD COLUMN "pendingIngredients" JSONB NOT NULL DEFAULT '{}';
