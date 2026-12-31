-- Every account that exists before this change is still owed the reduction of January 1st, 2027, even if it is deployed later.
ALTER TABLE "User" ADD COLUMN "specialReincarnationYear" INTEGER NOT NULL DEFAULT 2026;
-- New accounts start in the year they are created.
ALTER TABLE "User" ALTER COLUMN "specialReincarnationYear" SET DEFAULT (EXTRACT(year FROM (now() AT TIME ZONE 'UTC')))::integer;
