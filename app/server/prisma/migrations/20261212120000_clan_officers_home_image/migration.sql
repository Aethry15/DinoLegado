-- Clan officers: members the leader names to help run the clan.
ALTER TABLE "ClanMember" ADD COLUMN "officer" BOOLEAN NOT NULL DEFAULT false;

-- Image on the clan's home page, stored as a WebP the server produced.
ALTER TABLE "Clan" ADD COLUMN "homeImage" BYTEA;
ALTER TABLE "Clan" ADD COLUMN "homeImageUpdatedAt" TIMESTAMP(6);
