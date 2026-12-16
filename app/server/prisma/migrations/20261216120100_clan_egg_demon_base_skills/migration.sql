-- Demons hatched from a rank S, SS or SSS egg keep the innate skill of their ordinary race too:
-- the demon Pigmou (race 4) gets Charge Cornue (61103), the demon Winks (race 6) gets Coque (61102).
-- The demon Kabuki already had Insaisissable; the other ordinary races have no innate skill.
INSERT INTO "dinoz_skill" ("skillId", "dinozId", "state")
SELECT CASE d."raceId" WHEN 4 THEN 61103 ELSE 61102 END, d."id", true
FROM "Dinoz" AS d
WHERE d."clanEggRank" IN ('S', 'SS', 'SSS') AND d."raceId" IN (4, 6)
ON CONFLICT ("skillId", "dinozId") DO NOTHING;
