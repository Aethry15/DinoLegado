import { SWAMP_FLOODED_DAYS, SWAMP_FOG_DAYS } from '@dinorpg/core/models/place/placeListv2.js';

import type { Prisma } from '../../../../prisma/index.js';
import gameConfig from '../../config/game.config.js';
import { prisma } from '../../prisma.js';

type SwampEventReader = Pick<Prisma.TransactionClient, 'clanChampionship' | 'clanBattle'>;

export async function isSwampMovementBlocked(db: SwampEventReader = prisma, now = new Date()): Promise<boolean> {
	if (gameConfig.world.disableSwampMovementBlock || !SWAMP_FLOODED_DAYS.includes(now.getDay())) return false;
	return !(await isClanEventKeepingSwampOpen(db, now));
}

export async function isSwampFightBlocked(db: SwampEventReader = prisma, now = new Date()): Promise<boolean> {
	if (!gameConfig.world.disableSwampFightRules || !SWAMP_FOG_DAYS.includes(now.getDay())) return false;
	return !(await isClanEventKeepingSwampOpen(db, now));
}

async function isClanEventKeepingSwampOpen(db: SwampEventReader, now: Date): Promise<boolean> {
	if (!gameConfig.world.clanChampionshipEnabled) return false;

	const championship = await db.clanChampionship.findFirst({
		where: {
			registrationAt: { lte: now },
			finishedAt: null,
			phase: { in: ['registration', 'groups', 'finals'] }
		},
		select: { id: true }
	});
	if (championship) return true;

	const war = await db.clanBattle.findFirst({
		where: {
			startAt: { lte: now },
			endAt: { gt: now },
			finishedAt: null,
			championshipMatch: { is: null }
		},
		select: { id: true }
	});
	return war !== null;
}
