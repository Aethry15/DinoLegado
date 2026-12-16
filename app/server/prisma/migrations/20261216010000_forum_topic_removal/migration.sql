ALTER TABLE "forum_topic" ADD COLUMN "deletedAt" TIMESTAMPTZ(3), ADD COLUMN "deletedBy" UUID;
