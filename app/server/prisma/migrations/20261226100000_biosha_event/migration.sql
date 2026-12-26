-- «The Avengers, Bioshasday»: the two news of the event, his shared life and what each player took off it.
ALTER TYPE "NewsType" ADD VALUE IF NOT EXISTS 'biosha_hack';
ALTER TYPE "NewsType" ADD VALUE IF NOT EXISTS 'biosha_end';

CREATE TABLE "biosha_event" (
	"id" SERIAL NOT NULL,
	"startAt" TIMESTAMPTZ(3) NOT NULL,
	"endAt" TIMESTAMPTZ(3) NOT NULL,
	"maxHp" INTEGER NOT NULL,
	"hp" INTEGER NOT NULL,
	"defeatedAt" TIMESTAMPTZ(3),
	"finisherId" UUID,
	"closedAt" TIMESTAMPTZ(3),
	"rewardedAt" TIMESTAMPTZ(3),

	CONSTRAINT "biosha_event_pkey" PRIMARY KEY ("id"),
	CONSTRAINT "biosha_event_hp_check" CHECK ("hp" BETWEEN 0 AND "maxHp"),
	CONSTRAINT "biosha_event_dates_check" CHECK ("endAt" > "startAt")
);

CREATE TABLE "biosha_fighter" (
	"eventId" INTEGER NOT NULL,
	"userId" UUID NOT NULL,
	"damage" INTEGER NOT NULL DEFAULT 0,
	"attacks" INTEGER NOT NULL DEFAULT 0,
	"bestAttack" INTEGER NOT NULL DEFAULT 0,
	"day" INTEGER NOT NULL DEFAULT 0,
	"dayAttacks" INTEGER NOT NULL DEFAULT 0,
	"damageAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
	"rewardedAt" TIMESTAMPTZ(3),

	CONSTRAINT "biosha_fighter_pkey" PRIMARY KEY ("eventId", "userId"),
	CONSTRAINT "biosha_fighter_counts_check" CHECK ("damage" >= 0 AND "attacks" >= 0 AND "dayAttacks" >= 0)
);

CREATE UNIQUE INDEX "biosha_event_startAt_key" ON "biosha_event"("startAt");
CREATE INDEX "biosha_fighter_eventId_damage_idx" ON "biosha_fighter"("eventId", "damage" DESC);
CREATE INDEX "biosha_fighter_userId_idx" ON "biosha_fighter"("userId");

ALTER TABLE "biosha_event" ADD CONSTRAINT "biosha_event_finisherId_fkey"
	FOREIGN KEY ("finisherId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "biosha_fighter" ADD CONSTRAINT "biosha_fighter_eventId_fkey"
	FOREIGN KEY ("eventId") REFERENCES "biosha_event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "biosha_fighter" ADD CONSTRAINT "biosha_fighter_userId_fkey"
	FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
