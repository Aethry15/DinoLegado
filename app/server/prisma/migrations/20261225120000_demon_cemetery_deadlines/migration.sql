BEGIN;

-- When the Dinoz was last sacrificed (odd version) or recovered (even version).
-- Dinoz already in the cemetery start counting their 30 days now, so none is lost on installation.
ALTER TABLE public."DemonShopSacrifice"
  ADD COLUMN "changedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Dinoz recovered before this rule existed do not have to wait.
UPDATE public."DemonShopSacrifice" SET "changedAt" = now() - interval '48 hours' WHERE version % 2 = 0;

-- The rows that hang from a Dinoz go with it; the application deletes the Dinoz and the two tables
-- that keep its number without hanging from it.
DO $grant$
BEGIN
  IF current_database() = 'dinolegado_prod' THEN
    GRANT UPDATE ("changedAt") ON public."DemonShopSacrifice" TO prod_app;
    GRANT DELETE ON public."Dinoz", public."DirectFightReceipt", public."PepperMissionReceipt" TO prod_app;
  ELSIF current_database() = 'dinolegado_beta' THEN
    GRANT UPDATE ("changedAt") ON public."DemonShopSacrifice" TO beta_public_app;
    GRANT DELETE ON public."Dinoz", public."DirectFightReceipt", public."PepperMissionReceipt" TO beta_public_app;
  END IF;
END
$grant$;

COMMIT;
