-- What a clan paid to declare a war, so that it can be given back when a third clan cuts it short.
ALTER TABLE "ClanWar" ADD COLUMN "cost" JSONB NOT NULL DEFAULT '[]';
-- When a Dinoz that fell defending its castle may fight again.
ALTER TABLE "ClanWarDinoz" ADD COLUMN "recoversAt" TIMESTAMPTZ(3);
