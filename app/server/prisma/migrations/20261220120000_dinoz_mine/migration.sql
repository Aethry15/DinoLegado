-- La mina de las Minas de Coral: el Dino trabaja jornadas de 24 horas y no puede hacer nada más.
ALTER TYPE "DinozState" ADD VALUE IF NOT EXISTS 'mining';

-- Una fila por Dino: la jornada en curso, y después la fecha en que salió.
CREATE TABLE "dinoz_mine" (
    "dinozId" INTEGER NOT NULL,
    "zone" VARCHAR(16) NOT NULL,
    "startedAt" TIMESTAMPTZ(3) NOT NULL,
    "shiftEndsAt" TIMESTAMPTZ(3) NOT NULL,
    "leaving" BOOLEAN NOT NULL DEFAULT false,
    "shifts" INTEGER NOT NULL DEFAULT 0,
    "lastReport" JSONB,
    "endedAt" TIMESTAMPTZ(3),
    CONSTRAINT "dinoz_mine_pkey" PRIMARY KEY ("dinozId")
);

ALTER TABLE "dinoz_mine" ADD CONSTRAINT "dinoz_mine_dinozId_fkey"
    FOREIGN KEY ("dinozId") REFERENCES "Dinoz"("id") ON DELETE CASCADE ON UPDATE CASCADE;
