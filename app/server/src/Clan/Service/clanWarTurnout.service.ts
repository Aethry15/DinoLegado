import { CLAN_WAR_ACTIVE_MS, clanWarDay, clanWarSeasonDates } from '@dinorpg/core/models/clan/clanWar.js';
import {
	CLAN_WAR_ALLY_REPAIR,
	CLAN_WAR_ALLY_REPAIR_MAX,
	CLAN_WAR_MAX_ALLIES,
	CLAN_WAR_PRIZE_DAYS,
	CLAN_WAR_TURNOUT_MANA,
	clanWarCauldronMana,
	clanWarPrize,
	clanWarTurnout
} from '@dinorpg/core/models/clan/clanWarTurnout.js';
import { RewardEnum } from '@dinorpg/core/models/enums/Parser.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { NotificationType } from '@dinorpg/core/models/notif/notifType.js';

import {
	type ClanWarAlliance,
	type ClanWarSeason,
	GameLogType,
	MoneyType,
	type Prisma
} from '../../../../prisma/index.js';
import { createGameLog } from '../../Gamelog/Controller/gamelog.controller.js';
import { addItemToInventory } from '../../Inventory/Controller/addItem.controller.js';
import { newNotif } from '../../Notification/Service/notification.service.js';
import { addTreasureTicketTx } from '../../User/Controller/money.controller.js';

type Tx = Prisma.TransactionClient;
type Reader = Pick<Tx, 'clanMember' | 'clanWarGuard' | 'clanWarTurnout' | 'clanWarAlliance'>;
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

/** The player has taken part today: attacking, posting a guard or mending the wall of an ally. */
export function recordTurnout(tx: Tx, season: Season, clanId: number, userId: string, now: Date, repaired?: number) {
	const key = { seasonId: season.id, day: clanWarDay(now), userId };
	return tx.clanWarTurnout.upsert({
		where: { seasonId_day_userId: key },
		create: { ...key, clanId, repairedClanId: repaired },
		update: { repairedClanId: repaired }
	});
}

/** The players with a guard at these castles who have logged in since a day began. */
async function guardOwners(db: Pick<Tx, 'clanWarGuard'>, season: Season, clanIds: number[], day: number) {
	const guards = await db.clanWarGuard.findMany({
		where: {
			castle: { seasonId: season.id, clanId: { in: clanIds } },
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
export async function recordGuardOwners(tx: Tx, season: Season, clanIds: number[], day: number) {
	const owners = await guardOwners(tx, season, clanIds, day);
	await tx.clanWarTurnout.createMany({
		data: owners.map(owner => ({ seasonId: season.id, day, ...owner })),
		skipDuplicates: true
	});
}

export interface ClanTurnout {
	players: Set<string>;
	/** Active members, for the clan's share. */
	active: number;
	/** From 0 to 1. */
	share: number;
}

/** Who has taken part in a day in each clan, guards included. */
export async function turnoutOf(
	db: Reader,
	season: Season,
	clanIds: number[],
	day: number,
	now: Date
): Promise<Map<number, ClanTurnout>> {
	const rows = await db.clanWarTurnout.findMany({
		where: { seasonId: season.id, day, clanId: { in: clanIds } },
		select: { clanId: true, userId: true }
	});
	const all = [...rows, ...(await guardOwners(db, season, clanIds, day))];
	const turnout = new Map<number, ClanTurnout>();
	for (const clanId of clanIds) {
		const players = new Set(all.filter(row => row.clanId === clanId).map(row => row.userId));
		const active = await countActive(db, season, clanId, now);
		turnout.set(clanId, { players, active, share: clanWarTurnout(players.size, active) });
	}
	return turnout;
}

/**
 * The days that ended without having been paid yet: what each clan made with its own turnout and with
 * the cauldrons it shares. Null when there is none.
 */
export async function turnoutManaDue(tx: Tx, season: ClanWarSeason, clanIds: number[], now: Date) {
	const { startAt, endAt } = clanWarSeasonDates(season.startAt);
	if (now < startAt) return null;
	const first = season.settledDay === null ? clanWarDay(startAt) : season.settledDay + 1;
	const last = now >= endAt ? clanWarDay(endAt) : clanWarDay(now) - 1;
	if (last < first) return null;

	const alliances = (await alliancesOf(tx, season.id)).filter(alliance => alliance.acceptedAt);
	const mana = new Map<number, number>();
	const add = (clanId: number, amount: number) => mana.set(clanId, (mana.get(clanId) ?? 0) + amount);
	for (let day = first; day <= last; day++) {
		await recordGuardOwners(tx, season, clanIds, day);
		const turnout = await turnoutOf(tx, season, clanIds, day, now);
		const share = (clanId: number) => turnout.get(clanId)?.share ?? 0;
		for (const clanId of clanIds) add(clanId, CLAN_WAR_TURNOUT_MANA * share(clanId));
		for (const { askingClanId, askedClanId } of alliances) {
			const cauldron = clanWarCauldronMana(share(askingClanId), share(askedClanId));
			add(askingClanId, cauldron);
			add(askedClanId, cauldron);
		}
	}
	return { settledDay: last, mana };
}

// --- Allies ---------------------------------------------------------------------------------------

/** Every alliance of the season, the ones still waiting for an answer included. */
export const alliancesOf = (db: Pick<Tx, 'clanWarAlliance'>, seasonId: number) =>
	db.clanWarAlliance.findMany({ where: { seasonId }, orderBy: { id: 'asc' } });

const otherClan = (alliance: ClanWarAlliance, clanId: number) =>
	alliance.askingClanId === clanId ? alliance.askedClanId : alliance.askingClanId;

export const alliesAmong = (alliances: ClanWarAlliance[], clanId: number): number[] =>
	alliances
		.filter(({ acceptedAt, askingClanId, askedClanId }) => acceptedAt && [askingClanId, askedClanId].includes(clanId))
		.map(alliance => otherClan(alliance, clanId));

/** Nobody else can become an ally of these clans once they have all they may have. */
export async function dropRequestsOfFullClans(tx: Tx, seasonId: number, clanIds: number[]) {
	const alliances = await alliancesOf(tx, seasonId);
	const full = clanIds.filter(clanId => alliesAmong(alliances, clanId).length >= CLAN_WAR_MAX_ALLIES);
	await tx.clanWarAlliance.deleteMany({
		where: { seasonId, acceptedAt: null, OR: [{ askingClanId: { in: full } }, { askedClanId: { in: full } }] }
	});
}

/** Life points a clan has given back today to the wall of an ally. */
export async function repairedToday(
	db: Pick<Tx, 'clanWarTurnout'>,
	seasonId: number,
	clanId: number,
	allyId: number,
	now: Date
): Promise<number> {
	const repairs = await db.clanWarTurnout.count({
		where: { seasonId, day: clanWarDay(now), clanId, repairedClanId: allyId }
	});
	return Math.min(CLAN_WAR_ALLY_REPAIR_MAX, repairs * CLAN_WAR_ALLY_REPAIR);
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
	for (const [userId, { name, clanId, days }] of players) {
		const rank = ranks.get(clanId);
		if (!rank || days < CLAN_WAR_PRIZE_DAYS) continue;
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
