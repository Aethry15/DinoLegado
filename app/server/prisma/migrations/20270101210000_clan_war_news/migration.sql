-- The three news of the clan war, and the player who led each assault: the last one names those who did the most damage.
ALTER TYPE "NewsType" ADD VALUE IF NOT EXISTS 'clan_war_teaser';
ALTER TYPE "NewsType" ADD VALUE IF NOT EXISTS 'clan_war_start';
ALTER TYPE "NewsType" ADD VALUE IF NOT EXISTS 'clan_war_end';

ALTER TABLE "ClanWarAssault" ADD COLUMN "userId" UUID;
CREATE INDEX "ClanWarAssault_userId_idx" ON "ClanWarAssault"("userId");
ALTER TABLE "ClanWarAssault" ADD CONSTRAINT "ClanWarAssault_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
