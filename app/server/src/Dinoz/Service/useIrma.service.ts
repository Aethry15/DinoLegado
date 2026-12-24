import { IRMA_BATCH } from '@dinorpg/core/models/dinoz/dinozActions.js';
import { ItemEffect } from '@dinorpg/core/models/enums/ItemEffect.js';
import { StatTracking } from '@dinorpg/core/models/enums/StatsTracking.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { DinozState, type Prisma } from '../../../../prisma/index.js';
import { assertFreeForWorld } from '../../Clan/Service/championshipOccupation.js';
import { assertNoActiveMtDungeon } from '../../Dungeon/mtDungeonMembership.js';
import { removeItem } from '../../Inventory/Controller/removeItem.controller.js';
import { assertNotMining } from '../../Mine/mineGuard.js';
import { prisma } from '../../prisma.js';
import { incrementUserStat } from '../../Stats/stats.service.js';
import { ownsDinoz } from '../../User/Controller/ownsDinoz.controller.js';
import { withUserGameplayLock, withUserGameplayTransaction } from '../../utils/database/userGameplayLock.js';
import {
	assertDinozNotConcentrating,
	assertDinozNotConcentratingTx
} from '../Controller/concentrationDinoz.controller.js';
import { updateDinoz } from '../Controller/updateDinoz.controller.js';

type UseIrmaParams = {
	id: string;
};

export async function useIrma(req: FastifyRequest<{ Params: UseIrmaParams }>, reply: FastifyReply) {
	const dinozId = Number(req.params.id);
	if (!Number.isFinite(dinozId)) {
		throw new ExpectedError('invalidId', { statusCode: 400 });
	}
	const userId = req.user.id;
	return reply.send(await withUserGameplayLock(userId, () => useWorldIrma(userId, dinozId)));
}

/** The x5 option: five potions per Dinoz of the group, so each one gets five actions. */
export async function useIrmaBatch(req: FastifyRequest<{ Params: UseIrmaParams }>, reply: FastifyReply) {
	const dinozId = Number(req.params.id);
	if (!Number.isFinite(dinozId)) {
		throw new ExpectedError('invalidId', { statusCode: 400 });
	}
	const userId = req.user.id;
	return reply.send(await withUserGameplayTransaction(userId, tx => useWorldIrma(userId, dinozId, tx)));
}

async function useWorldIrma(userId: string, dinozId: number, batchTx?: Prisma.TransactionClient) {
	if (!batchTx && !(await ownsDinoz(userId, dinozId))) {
		throw new ExpectedError('dinozDoesNotBelongToUser', {
			params: {
				dinozId,
				userId
			}
		});
	}
	const db = batchTx ?? prisma;
	const dinoz = await db.dinoz.findUnique({
		where: { id: dinozId, ...(batchTx && { userId }) },
		select: {
			id: true,
			userId: true,
			leaderId: true,
			state: true,
			remaining: true,
			fight: true,
			gather: true,
			followers: { select: { id: true, userId: true, state: true, remaining: true, fight: true, gather: true } },
			user: {
				select: {
					id: true,
					items: true
				}
			}
		}
	});
	if (!dinoz || !dinoz.user) {
		throw new ExpectedError('dinozNotFound', {
			statusCode: 404,
			params: {
				dinozId
			}
		});
	}
	const team = [dinoz, ...(dinoz.followers ?? [])];
	if (batchTx && team.some(member => member.userId !== userId)) {
		throw new ExpectedError('dinozDoesNotBelongToUser', { params: { dinozId, userId } });
	}
	await assertFreeForWorld({ id: { in: team.map(member => member.id) } }, db);
	await assertNoActiveMtDungeon(userId, batchTx ? team.map(member => member.id) : [dinozId], db, 'useDungeonIrma');
	if (team.some(member => member.state === DinozState.clinic)) {
		throw new ExpectedError('clinic.treatmentInProgress', { statusCode: 409 });
	}
	assertNotMining(team.map(member => member.state));
	for (const teamDinoz of team) {
		if (batchTx) await assertDinozNotConcentratingTx(batchTx, teamDinoz.id);
		else await assertDinozNotConcentrating(teamDinoz.id);
	}
	const irmaItemId = itemList[Item.POTION_IRMA].itemId;
	const irmaQuantity = dinoz.user.items?.find(i => i.itemId === irmaItemId);
	if (batchTx) {
		// Every Dinoz of the group drinks `batch` potions: the first one acts now if it has to,
		// the rest wait as free actions (the hourglass).
		const needed = team.length * IRMA_BATCH;
		const inventory = { userId, itemId: irmaItemId };
		const debit = await batchTx.userItems.updateMany({
			where: { ...inventory, quantity: { gte: needed } },
			data: { quantity: { decrement: needed } }
		});
		if (debit.count !== 1) {
			throw new ExpectedError('notEnoughIrma', { statusCode: 400 });
		}
		await batchTx.userItems.deleteMany({ where: { ...inventory, quantity: 0 } });
		for (const dino of team) {
			// Having gathered is not having acted: only a move or a fight spends the action.
			await updateDinoz(
				dino.id,
				dino.fight
					? { remaining: { increment: IRMA_BATCH } }
					: { fight: true, gather: true, remaining: { increment: IRMA_BATCH - 1 } },
				batchTx
			);
		}
		await incrementUserStat(StatTracking.ITEM_USED, userId, needed, batchTx);
		return { category: ItemEffect.ACTION, value: needed };
	}
	// Only the Dinoz that moved or fought take a new action; having gathered does not spend it.
	const spent = team.filter(d => !d.fight);
	const neededIrma = spent.filter(d => d.remaining === 0).length;
	if (neededIrma > 0 && (!irmaQuantity || irmaQuantity.quantity < neededIrma)) {
		throw new ExpectedError('notEnoughIrma', { statusCode: 400 });
	}
	// Réactive fight/gather. Si remaining > 0, on décrémente.
	for (const dino of spent) {
		if (dino.remaining > 0) {
			await updateDinoz(dino.id, {
				fight: true,
				gather: true,
				remaining: { decrement: 1 }
			});
		} else {
			await updateDinoz(dino.id, {
				fight: true,
				gather: true
			});
		}
	}
	if (neededIrma > 0) {
		await removeItem(dinoz.user.id, irmaItemId, neededIrma);
		await incrementUserStat(StatTracking.ITEM_USED, dinoz.user.id, neededIrma);
	}
	return { category: ItemEffect.ACTION, value: neededIrma };
}
