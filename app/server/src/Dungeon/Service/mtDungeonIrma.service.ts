/** Dungeon-only action restoration. Use each living member’s remaining actions before charging a potion.
 * The run revision and all item/action mutations share one serializable transaction.
 */
import { StatTracking } from '@dinorpg/core/models/enums/StatsTracking.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';

import { Prisma } from '../../../../prisma/index.js';
import { prisma } from '../../prisma.js';
import { assertMtDungeonAvailable } from '../mtDungeonSuspension.js';
import { mtDungeonDependencies } from './mtDungeonRuntime.service.js';
import type { MtSessionIdentity } from './mtDungeonSession.service.js';

export class MtDungeonIrmaError extends Error {
	constructor(
		public readonly code:
			'not-found' | 'conflict' | 'party-defeated' | 'invalid-party' | 'actions-ready' | 'not-enough-irma'
	) {
		super(`MT dungeon Irma: ${code}`);
	}
}

export async function useMtDungeonIrma(
	identity: MtSessionIdentity,
	revision: number
): Promise<{ used: number; stock: number }> {
	if (!Number.isSafeInteger(revision) || revision < 0) throw new MtDungeonIrmaError('conflict');
	const deps = mtDungeonDependencies();
	return deps
		.withLock(identity.userId, async () =>
			prisma.$transaction(
				async tx => {
					const run = await tx.mtDungeonRun.findFirst({
						where: {
							userId: identity.userId,
							leaderDinozId: identity.leaderDinozId,
							leaderDinoz: { userId: identity.userId }
						},
						select: { id: true, revision: true, mapId: true }
					});
					if (!run) throw new MtDungeonIrmaError('not-found');
					assertMtDungeonAvailable(run.mapId);
					if (run.revision !== revision) throw new MtDungeonIrmaError('conflict');
					const members = await tx.dinoz.findMany({
						where: {
							userId: identity.userId,
							OR: [{ id: identity.leaderDinozId }, { leaderId: identity.leaderDinozId }]
						},
						select: { id: true, leaderId: true, life: true, fight: true, remaining: true }
					});
					if (!members.some(member => member.id === identity.leaderDinozId && member.leaderId === null))
						throw new MtDungeonIrmaError('invalid-party');
					if (members.every(member => member.life <= 0)) throw new MtDungeonIrmaError('party-defeated');
					const exhausted = members.filter(member => member.life > 0 && !member.fight);
					if (!exhausted.length) throw new MtDungeonIrmaError('actions-ready');
					const freeIds = exhausted.filter(member => member.remaining > 0).map(member => member.id);
					const paidIds = exhausted.filter(member => member.remaining <= 0).map(member => member.id);
					const used = paidIds.length;
					const irmaId = itemList[Item.POTION_IRMA].itemId;
					const stock = await tx.userItems.findUnique({
						where: { itemId_userId: { itemId: irmaId, userId: identity.userId } },
						select: { quantity: true }
					});
					if (used > 0) {
						const spent = await tx.userItems.updateMany({
							where: { itemId: irmaId, userId: identity.userId, quantity: { gte: used } },
							data: { quantity: { decrement: used } }
						});
						if (spent.count !== 1) throw new MtDungeonIrmaError('not-enough-irma');
						await tx.userTracking.upsert({
							where: { stat_userId: { stat: StatTracking.ITEM_USED, userId: identity.userId } },
							update: { quantity: { increment: used } },
							create: { stat: StatTracking.ITEM_USED, userId: identity.userId, quantity: used }
						});
					}
					for (const [ids, free] of [
						[freeIds, true],
						[paidIds, false]
					] as const) {
						if (!ids.length) continue;
						const restored = await tx.dinoz.updateMany({
							where: { userId: identity.userId, id: { in: ids }, fight: false },
							data: free ? { fight: true, remaining: { decrement: 1 } } : { fight: true }
						});
						if (restored.count !== ids.length) throw new MtDungeonIrmaError('conflict');
					}
					return { used, stock: (stock?.quantity ?? 0) - used };
				},
				{ isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
			)
		)
		.catch(error => {
			if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034')
				throw new MtDungeonIrmaError('conflict');
			throw error;
		});
}
