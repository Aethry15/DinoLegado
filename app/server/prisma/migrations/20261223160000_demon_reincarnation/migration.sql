-- Older reincarnations reset the appearance and stripped the Demon badge.
-- Check raceId rather than treating a cosmetic look or a rank as proof of race.
WITH demons AS (
    SELECT d.id, d."raceId", d."clanEggRank", r.letter,
           EXISTS (
               SELECT 1 FROM dinoz_status s
               WHERE s."dinozId" = d.id AND s."statusId" IN (41, 75)
           ) AS reincarnated
    FROM "Dinoz" d
    JOIN (VALUES (2, '0'), (4, '1'), (6, '2'), (8, '3'), (16, 'A'), (18, 'B'), (22, 'E'))
        AS r(id, letter) ON r.id = d."raceId"
    WHERE d.state IS DISTINCT FROM 'sacrificed'
), restored_badges AS (
    INSERT INTO dinoz_status ("statusId", "dinozId")
    SELECT 63, d.id FROM demons d
    WHERE NOT EXISTS (
        SELECT 1 FROM dinoz_status s WHERE s."dinozId" = d.id AND s."statusId" = 63
    )
    ON CONFLICT ("statusId", "dinozId") DO NOTHING
), restored_skills AS (
    -- Pigmou: Charge Cornue + Charge Pigmou. Winks: Coque + Dur a cuire.
    -- Preserve existing skills including any that the player disabled.
    INSERT INTO dinoz_skill ("skillId", "dinozId", state)
    SELECT k.skill, d.id, true
    FROM demons d
    JOIN (VALUES (4, 61103), (4, 61115), (6, 61102), (6, 61118))
        AS k(race, skill) ON k.race = d."raceId"
    WHERE (d.reincarnated OR d."clanEggRank" IN ('S', 'SS', 'SSS'))
      AND NOT EXISTS (
          SELECT 1 FROM dinoz_skill s WHERE s."dinozId" = d.id AND s."skillId" = k.skill
      )
    ON CONFLICT ("skillId", "dinozId") DO NOTHING
)
-- Only replace a growth digit on a matching reincarnated look. Keep the palette and all other traits.
UPDATE "Dinoz" d
SET display = overlay(d.display placing 'A' from 2 for 1)
FROM demons m
WHERE d.id = m.id AND m.reincarnated
  AND length(d.display) = 16 AND left(d.display, 1) = m.letter
  AND substring(d.display from 2 for 1) ~ '^[0-9]$';
