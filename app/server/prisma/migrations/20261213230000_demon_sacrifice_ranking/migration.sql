BEGIN;

ALTER TABLE public."DemonShopSacrifice"
  ADD COLUMN "withheldRankingPoints" INTEGER CHECK ("withheldRankingPoints" >= 0),
  ADD COLUMN "withheldRankingDinoz" INTEGER CHECK ("withheldRankingDinoz" BETWEEN 0 AND 1),
  ADD CONSTRAINT "DemonShopSacrifice_ranking_pair"
    CHECK (("withheldRankingPoints" IS NULL) = ("withheldRankingDinoz" IS NULL));

CREATE FUNCTION public.apply_demon_sacrifice_ranking()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $rank$
DECLARE
  owner_id uuid;
  dino_level integer;
  ranking_points integer;
  ranking_dinoz integer;
BEGIN
  -- An upsert runs BEFORE INSERT even when it will update an existing receipt.
  IF TG_OP = 'INSERT' AND EXISTS (
    SELECT FROM public."DemonShopSacrifice" s WHERE s."dinozId" = NEW."dinozId"
  ) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.version = OLD.version AND (NEW.version % 2 = 0 OR OLD."withheldRankingPoints" IS NOT NULL) THEN
      RETURN NEW;
    END IF;
  END IF;

  SELECT d."userId", d.level INTO STRICT owner_id, dino_level
  FROM public."Dinoz" d
  WHERE d.id = NEW."dinozId" AND d.state = 'sacrificed';

  SELECT r.points, r."dinozCount" INTO STRICT ranking_points, ranking_dinoz
  FROM public."Ranking" r WHERE r."userId" = owner_id
  FOR UPDATE;

  IF NEW.version % 2 = 1 THEN
    -- Some legacy accounts have fewer stored points than the sum of their Dinoz levels.
    -- Debit only what was available and record exactly what recovery should restore.
    NEW."withheldRankingPoints" := least(dino_level, greatest(0, ranking_points));
    NEW."withheldRankingDinoz" := CASE WHEN ranking_dinoz > 0 THEN 1 ELSE 0 END;
    ranking_points := ranking_points - NEW."withheldRankingPoints";
    ranking_dinoz := ranking_dinoz - NEW."withheldRankingDinoz";
  ELSE
    IF OLD."withheldRankingPoints" IS NULL OR OLD."withheldRankingDinoz" IS NULL THEN
      RAISE EXCEPTION 'Missing ranking contribution for sacrificed Dinoz';
    END IF;
    ranking_points := ranking_points + OLD."withheldRankingPoints";
    ranking_dinoz := ranking_dinoz + OLD."withheldRankingDinoz";
    NEW."withheldRankingPoints" := NULL;
    NEW."withheldRankingDinoz" := NULL;
  END IF;

  UPDATE public."Ranking" r
  SET points = ranking_points,
      "dinozCount" = ranking_dinoz,
      average = CASE WHEN ranking_dinoz > 0 THEN floor(ranking_points::numeric / ranking_dinoz + 0.5)::int ELSE 0 END
  WHERE r."userId" = owner_id;
  RETURN NEW;
END
$rank$;

CREATE TRIGGER "demon_sacrifice_apply_ranking"
BEFORE INSERT OR UPDATE OF version ON public."DemonShopSacrifice"
FOR EACH ROW EXECUTE FUNCTION public.apply_demon_sacrifice_ranking();

-- Reconcile only currently sacrificed Dinoz. Recovered Dinoz and unrelated scores are unchanged.
DO $backfill$
DECLARE
  sacrifice_id integer;
BEGIN
  FOR sacrifice_id IN
    SELECT s."dinozId"
    FROM public."DemonShopSacrifice" s JOIN public."Dinoz" d ON d.id = s."dinozId"
    WHERE d.state = 'sacrificed' AND s.version % 2 = 1
    ORDER BY d."userId", s."dinozId"
  LOOP
    UPDATE public."DemonShopSacrifice" s SET version = s.version WHERE s."dinozId" = sacrifice_id;
  END LOOP;
END
$backfill$;

COMMIT;
