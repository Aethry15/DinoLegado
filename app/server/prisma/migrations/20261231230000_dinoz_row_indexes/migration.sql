-- Both tables are always looked up by Dinoz, and without an index each lookup read the whole table.
-- Creating an index stops writes to its table while it lasts (reads go on). To avoid even that on a server
-- with players, run each line by hand beforehand with CREATE INDEX CONCURRENTLY: this migration then finds
-- them made and does nothing.
CREATE INDEX IF NOT EXISTS "dinoz_skill_unlockable_dinozId_idx" ON "dinoz_skill_unlockable"("dinozId");
CREATE INDEX IF NOT EXISTS "DinozCatch_dinozId_idx" ON "DinozCatch"("dinozId");
