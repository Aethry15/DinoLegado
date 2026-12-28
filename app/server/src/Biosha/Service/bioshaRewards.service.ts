import { BIOSHA_PRIZE } from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { CLAN_EGG_ITEM_IDS, drawClanEggRank } from '@dinorpg/core/models/clan/clanEgg.js';
import { RewardEnum } from '@dinorpg/core/models/enums/Parser.js';
import { StatTracking } from '@dinorpg/core/models/enums/StatsTracking.js';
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
import { LOLA_POTION, needsPotion } from './bioshaEvent.service.js';

type Tx = Prisma.TransactionClient;

/** Players paid in each round of the job, which has two minutes: the rest wait for the next one. */
const PLAYERS_PER_ROUND = 500;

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

/**
 * Gives the prize to every player who had an account when Biosha fell, whether they attacked him or not, each
 * one only once. If he escaped there is none. A player whose prize fails is tried again in the next round.
 */
export async function rewardBioshaPlayers(now = new Date(), limit = PLAYERS_PER_ROUND): Promise<number> {
	const events = await prisma.bioshaEvent.findMany({
		where: { closedAt: { not: null }, rewardedAt: null },
		select: { id: true, defeatedAt: true }
	});
	const { tickets, rankEgg } = BIOSHA_PRIZE;
	let rewarded = 0;
	for (const { id: eventId, defeatedAt } of events) {
		const players = defeatedAt
			? await prisma.user.findMany({
					where: {
						createdDate: { lte: defeatedAt },
						bioshaFights: { none: { eventId, rewardedAt: { not: null } } }
					},
					select: { id: true },
					orderBy: { id: 'asc' },
					take: limit
				})
			: [];
		let failed = false;
		for (const { id: userId } of players) {
			try {
				const paid = await withUserGameplayTransaction(userId, async tx => {
					const claim = await tx.$executeRaw`
						INSERT INTO biosha_fighter ("eventId", "userId", "rewardedAt")
						VALUES (${eventId}, ${userId}::uuid, ${now})
						ON CONFLICT ("eventId", "userId") DO UPDATE SET "rewardedAt" = EXCLUDED."rewardedAt"
						WHERE biosha_fighter."rewardedAt" IS NULL`;
					if (!claim) return false;
					const items = [
						...BIOSHA_PRIZE.items,
						...(rankEgg ? [{ item: CLAN_EGG_ITEM_IDS[drawClanEggRank()], quantity: 1 }] : [])
					];
					for (const { item, quantity } of items) await addItemToInventory(userId, item, quantity, tx);
					if (tickets) await addTreasureTicketTx(tx, userId, tickets);
					const rewards = JSON.stringify([
						...items.map(({ item, quantity }) => ({ rewardType: RewardEnum.ITEM, value: item, quantity })),
						...(tickets ? [{ rewardType: RewardEnum.TREASURE_TICKET, value: tickets, quantity: tickets }] : [])
					]);
					await newNotif(userId, NotificationType.BIOSHA_REWARD, rewards, tx);
					return true;
				});
				if (paid) rewarded++;
			} catch (error) {
				failed = true;
				console.error(`[Biosha] A prize of event ${eventId} will be tried again`, error);
			}
		}
		if (!failed && players.length < limit)
			await prisma.bioshaEvent.update({ where: { id: eventId }, data: { rewardedAt: now } });
	}
	return rewarded;
}
