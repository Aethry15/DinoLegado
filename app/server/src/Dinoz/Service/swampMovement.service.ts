import { SWAMP_FLOODED_DAYS } from '@dinorpg/core/models/place/placeListv2.js';

import type { Prisma } from '../../../../prisma/index.js';
import gameConfig from '../../config/game.config.js';
import { prisma } from '../../prisma.js';

type SwampEventReader = Pick<Prisma.TransactionClient, 'clanChampionship' | 'clanBattle'>;

export async function isSwampMovementBlocked(db: SwampEventReader = prisma, now = new Date()): Promise<boolean> {
	if (gameConfig.world.disableSwampMovementBlock || !SWAMP_FLOODED_DAYS.includes(now.getDay())) return false;
	if (!gameConfig.world.clanChampionshipEnabled) return true;

	const championship = await db.clanChampionship.findFirst({
		where: {
			registrationAt: { lte: now },
			finishedAt: null,
			phase: { in: ['registration', 'groups', 'finals'] }
		},
		select: { id: true }
	});
	if (championship) return false;

	const war = await db.clanBattle.findFirst({
		where: {
			startAt: { lte: now },
			endAt: { gt: now },
			finishedAt: null,
			championshipMatch: { is: null }
		},
		select: { id: true }
	});
	return war === null;
}
