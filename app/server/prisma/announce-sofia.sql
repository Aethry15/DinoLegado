WITH sent AS (
  INSERT INTO public.news_alert_delivery(campaign) VALUES ('sofia-ether-v1')
  ON CONFLICT DO NOTHING RETURNING campaign
), delivered AS (
  INSERT INTO public.notification(id, "userId", type, content)
  SELECT gen_random_uuid(), u.id, 'sofiaEther', '{}'::jsonb FROM public."User" u CROSS JOIN sent
  RETURNING "userId"
)
SELECT (SELECT count(*) FROM sent) AS first_send, count(*) AS delivered,
       (SELECT count(*) FROM public."User") AS accounts FROM delivered;
