import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';
import type { Prisma } from '../../../../prisma/index.js';
import { prisma } from '../../prisma.js';

type Reader = Pick<Prisma.TransactionClient, 'dinoz'>;

// Only a live board position occupies the Dino. The level cap has a separate, longer lifetime.
export function activeChampionshipSlot(now = new Date()): Prisma.ClanBattleDinozWhereInput {
	return {
		state: 'active',
		battle: { finishedAt: null, startAt: { lte: now }, endAt: { gt: now }, championshipMatch: { isNot: null } }
	};
}
export async function assertFreeForWorld(where: Prisma.DinozWhereInput, db: Reader = prisma) {
	const occupied = await db.dinoz.findFirst({
		where: { AND: [where, { clanBattles: { some: activeChampionshipSlot() } }] },
		select: { id: true }
	});
	if (occupied) throw new ExpectedError('clanBattle.occupied', { statusCode: 409 });
}
