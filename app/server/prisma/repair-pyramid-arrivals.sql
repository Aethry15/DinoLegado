-- One-time repair for accepted favors. Place 141 is CPYRA1 (Pyramid entrance).
UPDATE dinoz_mission AS m
SET progression = 1, "updatedAt" = CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
FROM "Dinoz" AS d
WHERE m."dinozId" = d.id AND d."placeId" = 141
  AND m."missionKey" IN ('gift5', 'gifta') AND NOT m."isCompleted"
  AND m.progression = 0 AND m.tracking = 0 AND m.state IS NULL
