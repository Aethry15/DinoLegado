import { BIOSHA_EGG_PERCENT, bioshaPrize } from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { CLAN_EGG_ITEM_IDS, type ClanEggRank, drawClanEggRank } from '@dinorpg/core/models/clan/clanEgg.js';
import { RewardEnum } from '@dinorpg/core/models/enums/Parser.js';
import { StatTracking } from '@dinorpg/core/models/enums/StatsTracking.js';
import { itemList } from '@dinorpg/core/models/items/itemList.js';
import { NotificationType } from '@dinorpg/core/models/notif/notifType.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';

import type { Prisma } from '../../../../prisma/client.js';
import { useStoredAction } from '../../Dinoz/Controller/updateDinoz.controller.js';
import { addItemToInventory } from '../../Inventory/Controller/addItem.controller.js';
import { newNotif } from '../../Notification/Service/notification.service.js';
import { prisma } from '../../prisma.js';
import { incrementUserStat } from '../../Stats/stats.service.js';
import { addTreasureTicketTx } from '../../User/Controller/money.controller.js';
import { withUserGameplayTransaction } from '../../utils/database/userGameplayLock.js';
import { bioshaRanking, LOLA_POTION, needsPotion } from './bioshaEvent.service.js';

type Tx = Prisma.TransactionClient;

/** More than the players of the game: every one of them is looked at for the prizes. */
const EVERYONE = 1_000_000;

/**
 * Each Dinoz of the group pays the attack like any other fight: with its action, with one it had stored or
 * with a potion. No more potions are drunk than the player was told, in case another tab used an action.
 */
export async function payBioshaAttack(tx: Tx, userId: string, dinozIds: number[], acceptedPotions: number) {
	const group = await tx.dinoz.findMany({
		where: { id: { in: dinozIds }, userId },
		select: { id: true, fight: true, remaining: true }
	});
	const thirsty = group.filter(needsPotion).map(dinoz => dinoz.id);
	const stored = group.filter(dinoz => !dinoz.fight && dinoz.remaining > 0).map(dinoz => dinoz.id);
	if (thirsty.length > acceptedPotions) throw new ExpectedError('biosha.costChanged', { statusCode: 409 });
	if (thirsty.length) {
		const potions = { userId, itemId: LOLA_POTION };
		const debit = await tx.userItems.updateMany({
			where: { ...potions, quantity: { gte: thirsty.length } },
			data: { quantity: { decrement: thirsty.length } }
		});
		if (debit.count !== 1) throw new ExpectedError('notEnoughIrma', { statusCode: 400 });
		await tx.userItems.deleteMany({ where: { ...potions, quantity: 0 } });
		await incrementUserStat(StatTracking.ITEM_USED, userId, thirsty.length, tx);
		// As always, what renews the action also lets the Dinoz gather again.
		await tx.dinoz.updateMany({ where: { id: { in: thirsty } }, data: { gather: true } });
	}
	if (stored.length)
		await tx.dinoz.updateMany({
			where: { id: { in: stored } },
			data: { gather: true, remaining: { decrement: 1 } }
		});
	await tx.dinoz.updateMany({ where: { id: { in: dinozIds } }, data: { fight: false } });
	await useStoredAction(dinozIds, tx);
}

/** The egg an attack may bring, with the ranks as rare as in the Clan Championship. Never over the most one can hold. */
export async function dropBioshaEgg(tx: Tx, userId: string, random = Math.random): Promise<ClanEggRank | null> {
	if (random() * 100 >= BIOSHA_EGG_PERCENT) return null;
	const rank = drawClanEggRank(random);
	const itemId = CLAN_EGG_ITEM_IDS[rank];
	const egg = Object.values(itemList).find(item => item.itemId === itemId);
	const held = await tx.userItems.findUnique({
		where: { itemId_userId: { itemId, userId } },
		select: { quantity: true }
	});
	if (!egg || (held?.quantity ?? 0) >= egg.maxQuantity) return null;
	await addItemToInventory(userId, itemId, 1, tx);
	return rank;
}

/**
 * Gives the prizes of the ranking once the event is closed, each player only once. If one of them fails, the
 * event stays unpaid and the next round of the job goes on with those who are left.
 */
export async function rewardBioshaFighters(now = new Date()): Promise<number> {
	const events = await prisma.bioshaEvent.findMany({
		where: { closedAt: { not: null }, rewardedAt: null },
		select: { id: true }
	});
	let rewarded = 0;
	for (const { id: eventId } of events) {
		let pending = false;
		for (const { userId, position, attacks } of await bioshaRanking(prisma, eventId, EVERYONE)) {
			const prize = bioshaPrize(position, attacks);
			if (!prize) continue;
			try {
				const paid = await withUserGameplayTransaction(userId, async tx => {
					const claim = await tx.bioshaFighter.updateMany({
						where: { eventId, userId, rewardedAt: null },
						data: { rewardedAt: now }
					});
					if (!claim.count) return false;
					for (const { item, quantity } of prize.items) await addItemToInventory(userId, item, quantity, tx);
					if (prize.tickets) await addTreasureTicketTx(tx, userId, prize.tickets);
					const rewards = [
						...prize.items.map(({ item, quantity }) => ({ rewardType: RewardEnum.ITEM, value: item, quantity })),
						...(prize.tickets
							? [{ rewardType: RewardEnum.TREASURE_TICKET, value: prize.tickets, quantity: prize.tickets }]
							: [])
					];
					await newNotif(userId, NotificationType.BIOSHA_REWARD, JSON.stringify(rewards), tx);
					return true;
				});
				if (paid) rewarded++;
			} catch (error) {
				pending = true;
				console.error(`[Biosha] The prize of position ${position} of event ${eventId} will be tried again`, error);
			}
		}
		if (!pending) await prisma.bioshaEvent.update({ where: { id: eventId }, data: { rewardedAt: now } });
	}
	return rewarded;
}
