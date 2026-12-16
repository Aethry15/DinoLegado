-- Rank-egg Dinoz: the extra life is now +50 for every rank. Those hatched before got, by rank,
-- F-C +20, B +30, A +50, S and SS +100, SSS +150: their maximum life moves by the difference.
-- A raise also goes to their current life, as when they hatched; a cut only keeps the current life
-- within the new maximum. A Dinoz at 0 life stays at 0.
WITH changed AS (
    SELECT "id",
           CASE "clanEggRank"
               WHEN 'F' THEN 30 WHEN 'E' THEN 30 WHEN 'D' THEN 30 WHEN 'C' THEN 30
               WHEN 'B' THEN 20
               WHEN 'S' THEN -50 WHEN 'SS' THEN -50
               WHEN 'SSS' THEN -100
           END AS "delta"
    FROM "Dinoz"
    WHERE "clanEggRank" IN ('F', 'E', 'D', 'C', 'B', 'S', 'SS', 'SSS')
)
UPDATE "Dinoz" AS d
SET "maxLife" = d."maxLife" + c."delta",
    "life" = CASE
        WHEN d."life" <= 0 THEN d."life"
        WHEN c."delta" > 0 THEN LEAST(d."life" + c."delta", d."maxLife" + c."delta")
        ELSE LEAST(d."life", d."maxLife" + c."delta")
    END
FROM changed AS c
WHERE d."id" = c."id";
