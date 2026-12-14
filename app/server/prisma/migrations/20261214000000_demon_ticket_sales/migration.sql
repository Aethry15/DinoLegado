-- A sale preserves the Dinoz and records the exact amount required to recover it.
CREATE TABLE "DemonTicketSale" (
  "id" SERIAL PRIMARY KEY,
  "dinozId" INTEGER NOT NULL UNIQUE REFERENCES "Dinoz"("id") ON DELETE CASCADE,
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "level" INTEGER NOT NULL CHECK ("level" BETWEEN 1 AND 80),
  "tickets" INTEGER NOT NULL CHECK ("tickets" BETWEEN 1 AND 8000),
  "soldAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "DemonTicketSale_userId_idx" ON "DemonTicketSale"("userId");

-- Independent of the recoverable receipt: buying/recovering never clears this marker.
CREATE TABLE "DemonShopDailyRefresh" (
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "day" DATE NOT NULL,
  PRIMARY KEY ("userId", "day")
);
