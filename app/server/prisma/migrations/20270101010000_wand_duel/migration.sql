-- «El duelo de las varitas»: its three news, the wand of each account, how much each fight wore down the shared shield
-- and the Dinoz changed into Pistache.
ALTER TYPE "NewsType" ADD VALUE IF NOT EXISTS 'wand_duel_teaser';
ALTER TYPE "NewsType" ADD VALUE IF NOT EXISTS 'wand_duel_start';
ALTER TYPE "NewsType" ADD VALUE IF NOT EXISTS 'wand_duel_end';

CREATE TYPE "Wand" AS ENUM ('fire', 'water', 'lightning', 'wood', 'air');

CREATE TABLE "wand_duel_event" (
	"id" SERIAL NOT NULL,
	"startAt" TIMESTAMPTZ(3) NOT NULL,
	"endAt" TIMESTAMPTZ(3) NOT NULL,
	"partHp" INTEGER NOT NULL,
	"brokenAt" TIMESTAMPTZ(3),
	"closedAt" TIMESTAMPTZ(3),
	"rewardedAt" TIMESTAMPTZ(3),

	CONSTRAINT "wand_duel_event_pkey" PRIMARY KEY ("id"),
	CONSTRAINT "wand_duel_event_partHp_check" CHECK ("partHp" > 0),
	CONSTRAINT "wand_duel_event_dates_check" CHECK ("endAt" > "startAt")
);

CREATE TABLE "wand_duel_player" (
	"eventId" INTEGER NOT NULL,
	"userId" UUID NOT NULL,
	"wand" "Wand",
	"receivedAt" TIMESTAMPTZ(3),
	"rewardedAt" TIMESTAMPTZ(3),

	CONSTRAINT "wand_duel_player_pkey" PRIMARY KEY ("eventId", "userId")
);

CREATE TABLE "wand_duel_hit" (
	"id" SERIAL NOT NULL,
	"eventId" INTEGER NOT NULL,
	"userId" UUID NOT NULL,
	"mask" "Wand" NOT NULL,
	"damage" INTEGER NOT NULL,
	"createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

	CONSTRAINT "wand_duel_hit_pkey" PRIMARY KEY ("id"),
	CONSTRAINT "wand_duel_hit_damage_check" CHECK ("damage" > 0)
);

CREATE TABLE "wand_duel_pistache" (
	"eventId" INTEGER NOT NULL,
	"dinozId" INTEGER NOT NULL,
	"createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

	CONSTRAINT "wand_duel_pistache_pkey" PRIMARY KEY ("eventId", "dinozId")
);

CREATE UNIQUE INDEX "wand_duel_event_startAt_key" ON "wand_duel_event"("startAt");
CREATE INDEX "wand_duel_player_userId_idx" ON "wand_duel_player"("userId");
CREATE INDEX "wand_duel_hit_eventId_mask_idx" ON "wand_duel_hit"("eventId", "mask");
CREATE INDEX "wand_duel_hit_eventId_userId_idx" ON "wand_duel_hit"("eventId", "userId");
CREATE INDEX "wand_duel_hit_userId_idx" ON "wand_duel_hit"("userId");
CREATE INDEX "wand_duel_pistache_dinozId_idx" ON "wand_duel_pistache"("dinozId");

ALTER TABLE "wand_duel_player" ADD CONSTRAINT "wand_duel_player_eventId_fkey"
	FOREIGN KEY ("eventId") REFERENCES "wand_duel_event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "wand_duel_player" ADD CONSTRAINT "wand_duel_player_userId_fkey"
	FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "wand_duel_hit" ADD CONSTRAINT "wand_duel_hit_eventId_fkey"
	FOREIGN KEY ("eventId") REFERENCES "wand_duel_event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "wand_duel_hit" ADD CONSTRAINT "wand_duel_hit_userId_fkey"
	FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "wand_duel_pistache" ADD CONSTRAINT "wand_duel_pistache_eventId_fkey"
	FOREIGN KEY ("eventId") REFERENCES "wand_duel_event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "wand_duel_pistache" ADD CONSTRAINT "wand_duel_pistache_dinozId_fkey"
	FOREIGN KEY ("dinozId") REFERENCES "Dinoz"("id") ON DELETE CASCADE ON UPDATE CASCADE;
