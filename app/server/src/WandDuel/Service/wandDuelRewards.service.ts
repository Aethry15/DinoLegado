import { RewardEnum } from '@dinorpg/core/models/enums/Parser.js';
import { Item } from '@dinorpg/core/models/items/itemList.js';
import { NotificationType } from '@dinorpg/core/models/notif/notifType.js';
import {
	WAND_DUEL_NAPODINOS,
	WAND_DUEL_SPHERE_ITEMS,
	WAND_DUEL_SPHERES
} from '@dinorpg/core/models/wandDuel/wandDuel.js';

import { addItemToInventory } from '../../Inventory/Controller/addItem.controller.js';
import { newNotif } from '../../Notification/Service/notification.service.js';
import { prisma } from '../../prisma.js';
import { withUserGameplayTransaction } from '../../utils/database/userGameplayLock.js';

/** Players paid in each round of the job, which has two minutes: the rest wait for the next one. */
const PLAYERS_PER_ROUND = 500;

/** Each sphere is drawn on its own: they may be two of the same element. The Napodino is the same for everyone. */
function drawPrize(): Map<Item, number> {
	const prize = new Map<Item, number>();
	for (let i = 0; i < WAND_DUEL_SPHERES; i++) {
		const item = WAND_DUEL_SPHERE_ITEMS[Math.floor(Math.random() * WAND_DUEL_SPHERE_ITEMS.length)];
		prize.set(item, (prize.get(item) ?? 0) + 1);
	}
	return prize.set(Item.GOLDEN_NAPODINO, WAND_DUEL_NAPODINOS);
}

/**
 * Gives the prize to every player who had an account when the shield fell, each one only once. If it held there is none.
 * A player whose prize fails is tried again in the next round.
 */
export async function rewardWandDuelPlayers(now = new Date(), limit = PLAYERS_PER_ROUND): Promise<number> {
	const events = await prisma.wandDuelEvent.findMany({
		where: { closedAt: { not: null }, rewardedAt: null },
		select: { id: true, brokenAt: true }
	});
	let rewarded = 0;
	for (const { id: eventId, brokenAt } of events) {
		const players = brokenAt
			? await prisma.user.findMany({
					where: {
						createdDate: { lte: brokenAt },
						wandDuelWands: { none: { eventId, rewardedAt: { not: null } } }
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
						INSERT INTO wand_duel_player ("eventId", "userId", "rewardedAt")
						VALUES (${eventId}, ${userId}::uuid, ${now})
						ON CONFLICT ("eventId", "userId") DO UPDATE SET "rewardedAt" = EXCLUDED."rewardedAt"
						WHERE wand_duel_player."rewardedAt" IS NULL`;
					if (!claim) return false;
					const prize = [...drawPrize()];
					for (const [item, quantity] of prize) await addItemToInventory(userId, item, quantity, tx);
					const rewards = prize.map(([value, quantity]) => ({ rewardType: RewardEnum.ITEM, value, quantity }));
					await newNotif(userId, NotificationType.WAND_DUEL_REWARD, JSON.stringify(rewards), tx);
					return true;
				});
				if (paid) rewarded++;
			} catch (error) {
				failed = true;
				console.error(`[WandDuel] A prize of event ${eventId} will be tried again`, error);
			}
		}
		if (!failed && players.length < limit)
			await prisma.wandDuelEvent.update({ where: { id: eventId }, data: { rewardedAt: now } });
	}
	return rewarded;
}
