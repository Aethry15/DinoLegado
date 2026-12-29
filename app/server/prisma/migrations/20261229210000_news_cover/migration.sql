BEGIN;
SET LOCAL lock_timeout = '3s';
CREATE TABLE public.game_news_cover (
 "newsId" integer PRIMARY KEY REFERENCES public.news(id) ON DELETE CASCADE,
 image bytea NOT NULL CHECK (octet_length(image) BETWEEN 1 AND 1000000),
 revision integer NOT NULL CHECK (revision > 0),
 "updatedBy" uuid NOT NULL,
 "updatedAt" timestamptz NOT NULL DEFAULT now()
);
DO $grant$
BEGIN
 IF current_database() = 'dinolegado_prod' THEN
  GRANT SELECT, INSERT, UPDATE ON public.game_news_cover TO prod_app;
 ELSIF current_database() = 'dinolegado_beta' THEN
  GRANT SELECT, INSERT, UPDATE ON public.game_news_cover TO beta_public_app;
 END IF;
END
$grant$;
COMMIT;
