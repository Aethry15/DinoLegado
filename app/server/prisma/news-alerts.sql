-- Run once before enabling official notifications. Baseline historical publications only.
BEGIN;
CREATE TABLE IF NOT EXISTS public.news_alert_delivery (
  campaign text PRIMARY KEY,
  sent_at timestamptz NOT NULL DEFAULT now()
);
WITH init AS (
  INSERT INTO public.news_alert_delivery(campaign) VALUES ('baseline-v1')
  ON CONFLICT DO NOTHING RETURNING campaign
)
INSERT INTO public.news_alert_delivery(campaign)
SELECT 'news:' || id FROM public.news CROSS JOIN init
WHERE "isPublished" AND "publishedAt" <= CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
ON CONFLICT DO NOTHING;
COMMIT;
