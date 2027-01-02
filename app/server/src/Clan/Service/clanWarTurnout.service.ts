import { CLAN_WAR_ACTIVE_MS, clanWarDay, clanWarSeasonDates } from '@dinorpg/core/models/clan/clanWar.js';
import { CLAN_WAR_PRIZE_DAYS, clanWarPrize } from '@dinorpg/core/models/clan/clanWarPrize.js';
import { RewardEnum } from '@dinorpg/core/models/enums/Parser.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { NotificationType } from '@dinorpg/core/models/notif/notifType.js';

import { type ClanWarSeason, GameLogType, MoneyType, type Prisma } from '../../../../prisma/index.js';
import { createGameLog } from '../../Gamelog/Controller/gamelog.controller.js';
import { addItemToInventory } from '../../Inventory/Controller/addItem.controller.js';
import { newNotif } from '../../Notification/Service/notification.service.js';
import { addTreasureTicketTx } from '../../User/Controller/money.controller.js';
import { lockUserGameplayTransaction } from '../../utils/database/userGameplayLock.js';

type Tx = Prisma.TransactionClient;
type Season = Pick<ClanWarSeason, 'id' | 'startAt'>;

const dayStart = (day: number) => new Date(day * 24 * 60 * 60 * 1000);

// --- Members --------------------------------------------------------------------------------------

/**
 * Members taking part in the season: those who joined before its wars began. Changing clans later is
 * allowed, but the Dinoz stay out until the next edition.
 */
export const fightingMember = (season: Pick<ClanWarSeason, 'startAt'>) => ({
	dateJoin: { lt: clanWarSeasonDates(season.startAt).truceEndAt }
});

export const countActive = (
	db: Pick<Tx, 'clanMember'>,
	season: Pick<ClanWarSeason, 'startAt'>,
	clanId: number,
	now: Date
) =>
	db.clanMember.count({
		where: {
			clanId,
			...fightingMember(season),
			user: { lastLogin: { gte: new Date(now.getTime() - CLAN_WAR_ACTIVE_MS) } }
		}
	});

// --- Turnout --------------------------------------------------------------------------------------

/** The player has taken part today: attacking or posting a guard. */
export function recordTurnout(tx: Tx, season: Season, clanId: number, userId: string, now: Date) {
	const key = { seasonId: season.id, day: clanWarDay(now), userId };
	return tx.clanWarTurnout.upsert({
		where: { seasonId_day_userId: key },
		create: { ...key, clanId },
		update: {}
	});
}

/** The players with a guard at the castles, or at the one of a clan, who have logged in since a day began. */
async function guardOwners(db: Pick<Tx, 'clanWarGuard'>, season: Season, day: number, clanId?: number) {
	const guards = await db.clanWarGuard.findMany({
		where: {
			castle: { seasonId: season.id, clanId },
			dinoz: { user: { lastLogin: { gte: dayStart(day) }, ClanMember: fightingMember(season) } }
		},
		select: {
			castle: { select: { clanId: true } },
			dinoz: { select: { userId: true, user: { select: { ClanMember: { select: { clanId: true } } } } } }
		}
	});
	return guards.flatMap(({ castle, dinoz }) =>
		dinoz.userId && dinoz.user?.ClanMember?.clanId === castle.clanId
			? [{ clanId: castle.clanId, userId: dinoz.userId }]
			: []
	);
}

/** Those who defend take part too. Kept before their guards go, and at the end of each day. */
export async function recordGuardOwners(tx: Tx, season: Season, day: number, clanId?: number) {
	const owners = await guardOwners(tx, season, day, clanId);
	await tx.clanWarTurnout.createMany({
		data: owners.map(owner => ({ seasonId: season.id, day, ...owner })),
		skipDuplicates: true
	});
}

/** Records the days that ended since the last time, and returns the latest of them. Null when there is none. */
export async function recordEndedDays(tx: Tx, season: ClanWarSeason, now: Date): Promise<number | null> {
	const { startAt, endAt } = clanWarSeasonDates(season.startAt);
	if (now < startAt) return null;
	const first = season.settledDay === null ? clanWarDay(startAt) : season.settledDay + 1;
	const last = now >= endAt ? clanWarDay(endAt) : clanWarDay(now) - 1;
	if (last < first) return null;
	for (let day = first; day <= last; day++) await recordGuardOwners(tx, season, day);
	return last;
}

/** Days a player has taken part in so far, today included. */
export async function daysTakenPart(
	db: Pick<Tx, 'clanWarGuard' | 'clanWarTurnout'>,
	season: Season,
	clanId: number,
	userId: string,
	now: Date
): Promise<number> {
	const day = clanWarDay(now);
	const turnouts = await db.clanWarTurnout.findMany({ where: { seasonId: season.id, userId }, select: { day: true } });
	const recorded = turnouts.some(turnout => turnout.day === day);
	const defends = !recorded && (await guardOwners(db, season, day, clanId)).some(owner => owner.userId === userId);
	return turnouts.length + (defends ? 1 : 0);
}

// --- Prizes ---------------------------------------------------------------------------------------

/**
 * Pays every player who took part on enough days, in the transaction that ends the season, by the final
 * rank of the clan. Leaving the clan keeps its prize.
 */
export async function awardClanWarPrizes(tx: Tx, season: Season, ranks: Map<number, number>) {
	const turnouts = await tx.clanWarTurnout.findMany({
		where: { seasonId: season.id },
		orderBy: { day: 'asc' },
		select: { userId: true, clanId: true, user: { select: { name: true } } }
	});
	const players = new Map<string, { name: string; clanId: number; days: number }>();
	for (const { userId, clanId, user } of turnouts) {
		players.set(userId, { name: user.name, clanId, days: (players.get(userId)?.days ?? 0) + 1 });
	}
	const napodino = itemList[Item.GOLDEN_NAPODINO];
	// In the order every action that takes several accounts follows.
	for (const userId of [...players.keys()].sort()) {
		const { name, clanId, days } = players.get(userId)!;
		const rank = ranks.get(clanId);
		if (!rank || days < CLAN_WAR_PRIZE_DAYS) continue;
		await lockUserGameplayTransaction(tx, userId);
		const { gold, goldenNapodinos, treasureTickets } = clanWarPrize(rank);
		const wallet = await tx.userWallet.upsert({
			where: { userId_type: { userId, type: MoneyType.GOLD } },
			create: { userId, type: MoneyType.GOLD, amount: gold },
			update: { amount: { increment: gold } }
		});
		await createGameLog(
			{
				type: GameLogType.GoldWon,
				userId,
				userNameSnapshot: name,
				values: [String(gold)],
				metadata: {
					source: 'clanWar',
					seasonId: season.id,
					clanId,
					rank,
					amount: gold,
					wallet: MoneyType.GOLD,
					previousAmount: wallet.amount - gold,
					newAmount: wallet.amount
				}
			},
			tx
		);
		const rewards = [{ rewardType: RewardEnum.GOLD, value: gold, quantity: gold }];
		// Napodinos stop at the inventory's limit, like every other prize.
		const held = await tx.userItems.findUnique({
			where: { itemId_userId: { itemId: napodino.itemId, userId } },
			select: { quantity: true }
		});
		const napodinos = Math.min(goldenNapodinos, Math.max(0, napodino.maxQuantity - (held?.quantity ?? 0)));
		if (napodinos > 0) {
			await addItemToInventory(userId, napodino.itemId, napodinos, tx);
			rewards.push({ rewardType: RewardEnum.ITEM, value: napodino.itemId, quantity: napodinos });
		}
		await addTreasureTicketTx(tx, userId, treasureTickets);
		rewards.push({ rewardType: RewardEnum.TREASURE_TICKET, value: treasureTickets, quantity: treasureTickets });
		await newNotif(userId, NotificationType.CLAN_WAR_REWARD, JSON.stringify(rewards), tx);
	}
}
