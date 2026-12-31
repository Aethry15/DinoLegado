import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { SWAMP_FLOODED_DAYS, SWAMP_FOG_DAYS, SWAMP_FREE_REWARD } from '@dinorpg/core/models/place/placeListv2.js';

import type { Prisma } from '../../../../prisma/index.js';
import gameConfig from '../../config/game.config.js';
import { prisma } from '../../prisma.js';

type SwampEventReader = Pick<Prisma.TransactionClient, 'clanChampionship' | 'clanBattle'>;
export type SwampVisitor = { rewards: { rewardId: number }[] };

const isFreeInSwamp = (user: SwampVisitor) => user.rewards.some(reward => reward.rewardId === SWAMP_FREE_REWARD);

export function isSwampFightBlocked(user: SwampVisitor, placeId: PlaceEnum | null, now = new Date()): boolean {
	return (
		placeId === PlaceEnum.MARAIS_COLLANT &&
		gameConfig.world.disableSwampFightRules &&
		SWAMP_FOG_DAYS.includes(now.getDay()) &&
		!isFreeInSwamp(user)
	);
}

export async function isSwampMovementBlocked(
	user: SwampVisitor,
	db: SwampEventReader = prisma,
	now = new Date()
): Promise<boolean> {
	if (isFreeInSwamp(user)) return false;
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
