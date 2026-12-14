BEGIN;

ALTER TABLE "DemonShopOffer" ADD COLUMN "generation" INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX "DemonShopOffer_userId_day_slot_generation_key"
  ON "DemonShopOffer" ("userId", "day", "slot", "generation");
DROP INDEX "DemonShopOffer_userId_day_slot_key";

CREATE TABLE "DemonShopSacrifice" (
  "dinozId" INTEGER PRIMARY KEY REFERENCES "Dinoz" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "price" INTEGER NOT NULL CHECK ("price" BETWEEN 1 AND 8000),
  "version" INTEGER NOT NULL CHECK ("version" > 0)
);

DO $grant$
BEGIN
  IF current_database() = 'dinolegado_prod' THEN
    GRANT SELECT, INSERT, UPDATE ("price", "version") ON "DemonShopSacrifice" TO prod_app;
  ELSIF current_database() = 'dinolegado_beta' THEN
    GRANT SELECT, INSERT, UPDATE ("price", "version") ON "DemonShopSacrifice" TO beta_public_app;
  END IF;
END
$grant$;

CREATE FUNCTION public.require_demon_shop_recovery()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $guard$
BEGIN
  IF OLD.state = 'sacrificed' AND (
    NEW."userId" IS DISTINCT FROM OLD."userId"
    OR NEW.level IS DISTINCT FROM OLD.level
    OR NEW."placeId" IS DISTINCT FROM OLD."placeId"
    OR NEW.following IS DISTINCT FROM OLD.following
    OR (NEW.state IS DISTINCT FROM OLD.state AND (
      NEW.state IS NOT NULL OR NOT EXISTS (
        SELECT FROM public."DemonShopSacrifice" WHERE "dinozId" = OLD.id AND version % 2 = 0
      )
    ))
  ) THEN
    RAISE EXCEPTION 'El Dino sacrificado solo puede recuperarse en la Tienda Demonio';
  END IF;
  RETURN NEW;
END
$guard$;

CREATE TRIGGER "dinoz_require_demon_shop_recovery"
BEFORE UPDATE OF state, "userId", level, "placeId", following ON public."Dinoz"
FOR EACH ROW WHEN (OLD.state = 'sacrificed')
EXECUTE FUNCTION public.require_demon_shop_recovery();

COMMIT;
