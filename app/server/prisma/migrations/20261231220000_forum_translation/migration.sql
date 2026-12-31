BEGIN;
SET LOCAL lock_timeout = '3s';
CREATE TABLE public.forum_translation (
  "messageId" integer NOT NULL REFERENCES public.forum_message(id) ON DELETE CASCADE,
  lang text NOT NULL CHECK (lang IN ('es','fr','en','de')),
  source_hash text NOT NULL,
  body text NOT NULL,
  PRIMARY KEY ("messageId", lang)
);
CREATE FUNCTION public.clear_forum_translation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM public.forum_translation WHERE "messageId" = OLD.id;
  RETURN NEW;
END $$;
CREATE TRIGGER forum_translation_reset AFTER UPDATE OF content, "deletedAt" ON public.forum_message
FOR EACH ROW WHEN (OLD.content IS DISTINCT FROM NEW.content OR OLD."deletedAt" IS DISTINCT FROM NEW."deletedAt")
EXECUTE FUNCTION public.clear_forum_translation();
DO $grant$
BEGIN
 IF current_database() = 'dinolegado_prod' THEN
  GRANT SELECT, INSERT, UPDATE, DELETE ON public.forum_translation TO prod_app;
 ELSIF current_database() = 'dinolegado_beta' THEN
  GRANT SELECT, INSERT, UPDATE, DELETE ON public.forum_translation TO beta_public_app;
 END IF;
END
$grant$;
COMMIT;
