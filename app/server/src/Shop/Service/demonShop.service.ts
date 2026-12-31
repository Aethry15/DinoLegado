import { randomInt } from 'node:crypto';

import { raceList } from '@dinorpg/core/models/dinoz/raceList.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { RaceEnum } from '@dinorpg/core/models/enums/Race.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { Reward } from '@dinorpg/core/models/rewards/rewardList.js';
import type { DemonShopInventory, DemonShopRecovery, DemonShopTrade } from '@dinorpg/core/models/shop/demonShop.js';
import { uSkillsToPlayerFieldMap } from '@dinorpg/core/models/skills/skillList.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';

import { type DemonShopProfile, type Dinoz, DinozState, GameLogType, type Prisma } from '../../../../prisma/index.js';
import { assertNotInClanBattle } from '../../Clan/Service/clanBattle.service.js';
import { addMultipleUnlockableSkills } from '../../Dinoz/Controller/addMultipleSkill.controller.js';
import { assertNoDemyomCurseTx } from '../../Dinoz/demyomCurseRestriction.js';
import { safeCreateGameLog } from '../../Gamelog/Controller/gamelog.controller.js';
import { assertDinozNotInActiveTournamentTx } from '../../Market/Helpers/market.helper.js';
import { discoverUserSkillsTx } from '../../Skill/Controller/discoveredUserSkills.controller.js';
import { withUserGameplayTransaction } from '../../utils/database/userGameplayLock.js';
import { generateDinozDisplay } from '../../utils/dinoz/displayDinoz.js';
import { assertDinozShopCapacity, registerPurchasedDinoz } from '../Controller/registerPurchasedDinoz.js';
import {
	canRecoverDemonSacrifice,
	demonDeletionDate,
	isDemonShopEnabled,
	nextDemonSacrificeDate
} from './demonCemetery.service.js';
import { demonSacrificePrices } from './demonSacrificePrices.js';
import { createDemonStartingProfile } from './demonStartingProfile.js';

const dailyOfferCount = 6;
const shopPlace = PlaceEnum.CIMETIERE;
const maxTickets = itemList[Item.DEMON_TICKET].maxQuantity;
const tradeDinozSelect = {
	id: true,
	name: true,
	level: true,
	raceId: true,
	display: true,
	life: true,
	maxLife: true,
	nbrUpFire: true,
	nbrUpWood: true,
	nbrUpWater: true,
	nbrUpLightning: true,
	nbrUpAir: true,
	skills: { select: { skillId: true }, orderBy: { id: 'asc' } }
} as const satisfies Prisma.DinozSelect;

function formatTradeDinoz(
	dinoz: Prisma.DinozGetPayload<{ select: typeof tradeDinozSelect }>,
	price: number,
	version: number
): DemonShopTrade {
	return {
		id: dinoz.id,
		name: dinoz.name,
		level: dinoz.level,
		raceId: dinoz.raceId as RaceEnum,
		display: dinoz.display,
		life: dinoz.life,
		maxLife: dinoz.maxLife,
		price,
		version,
		elements: {
			fire: dinoz.nbrUpFire,
			wood: dinoz.nbrUpWood,
			water: dinoz.nbrUpWater,
			lightning: dinoz.nbrUpLightning,
			air: dinoz.nbrUpAir
		},
		skillIds: dinoz.skills.map(skill => skill.skillId)
	};
}

export function canAccessDemonShop(
	dinoz: Pick<Dinoz, 'placeId' | 'state'>,
	rewards: readonly { rewardId: number }[]
): boolean {
	return (
		isDemonShopEnabled() &&
		dinoz.placeId === shopPlace &&
		dinoz.state === null &&
		rewards.some(reward => reward.rewardId === Reward.DEMON)
	);
}

async function assertScroll(tx: Prisma.TransactionClient, userId: string): Promise<void> {
	const reward = await tx.userRewards.findUnique({
		where: { rewardId_userId: { rewardId: Reward.DEMON, userId } },
		select: { rewardId: true }
	});
	if (!isDemonShopEnabled() || !reward) {
		throw new ExpectedError('demonShop.unavailable', { statusCode: 403 });
	}
}

async function assertAccess(tx: Prisma.TransactionClient, userId: string, dinozId: number): Promise<void> {
	await assertScroll(tx, userId);
	const dinoz = await tx.dinoz.findFirst({
		where: { id: dinozId, userId, life: { gt: 0 }, placeId: shopPlace, state: null },
		select: { leaderId: true }
	});
	if (!dinoz) {
		throw new ExpectedError('demonShop.unavailable', { statusCode: 403 });
	}
	const run = await tx.mtDungeonRun.findFirst({
		where: { userId, leaderDinozId: dinoz.leaderId ?? dinozId },
		select: { id: true }
	});
	if (run) throw new ExpectedError('demonShop.unavailable', { statusCode: 403 });
}

async function currentUtcDay(tx: Prisma.TransactionClient) {
	const [clock] = await tx.$queryRaw<{ day: string }[]>`
		SELECT to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day
	`;
	return { label: clock.day, date: new Date(clock.day + 'T00:00:00.000Z') };
}

async function countTickets(tx: Prisma.TransactionClient, userId: string) {
	const tickets = await tx.userItems.findUnique({
		where: { itemId_userId: { userId, itemId: Item.DEMON_TICKET } },
		select: { quantity: true }
	});
	return tickets?.quantity ?? 0;
}

async function spendTickets(tx: Prisma.TransactionClient, userId: string, amount: number) {
	const debit = await tx.userItems.updateMany({
		where: { userId, itemId: Item.DEMON_TICKET, quantity: { gte: amount } },
		data: { quantity: { decrement: amount } }
	});
	if (debit.count !== 1) throw new ExpectedError('demonShop.insufficientTickets');
}

// Read from its own table and not through the Dinoz: Prisma returns the dates of a nested row
// shifted when the database session is not in UTC.
function findLastTrade(tx: Prisma.TransactionClient, dinozId: number) {
	return tx.demonShopSacrifice.findUnique({ where: { dinozId }, select: { version: true, changedAt: true } });
}

async function listSacrificed(tx: Prisma.TransactionClient, userId: string): Promise<DemonShopTrade[]> {
	const sales = await tx.demonShopSacrifice.findMany({
		where: { dinoz: { userId, state: DinozState.sacrificed } },
		select: { price: true, version: true, changedAt: true, dinoz: { select: tradeDinozSelect } },
		orderBy: { dinozId: 'asc' }
	});
	return sales
		.filter(sale => canRecoverDemonSacrifice(sale))
		.map(({ dinoz, ...sale }) => ({
			...formatTradeDinoz(dinoz, sale.price, sale.version),
			deletedAt: demonDeletionDate(sale).toISOString()
		}));
}

export async function getSacrificedDinoz(userId: string): Promise<DemonShopRecovery> {
	return withUserGameplayTransaction(userId, async tx => {
		await assertScroll(tx, userId);
		return { tickets: await countTickets(tx, userId), sacrificed: await listSacrificed(tx, userId) };
	});
}

function currentOffers(tx: Prisma.TransactionClient, userId: string, day: Date) {
	return tx.demonShopOffer.findMany({
		where: { userId, day },
		distinct: ['slot'],
		orderBy: [{ slot: 'asc' }, { generation: 'desc' }]
	});
}

async function generateOffers(
	tx: Prisma.TransactionClient,
	userId: string,
	day: Date,
	slots: readonly { slot: number; generation: number }[],
	profiles: readonly DemonShopProfile[]
) {
	if (!profiles.length || !slots.length) return;
	const pool = [...profiles];
	while (pool.length < slots.length) pool.push(profiles[randomInt(profiles.length)]);
	for (let index = pool.length - 1; index > 0; index--) {
		const other = randomInt(index + 1);
		[pool[index], pool[other]] = [pool[other], pool[index]];
	}
	await tx.demonShopOffer.createMany({
		data: slots.map((slot, index) => ({
			...slot,
			userId,
			day,
			raceId: pool[index].raceId,
			price: pool[index].price,
			display: generateDinozDisplay(raceList[pool[index].raceId as RaceEnum], '0', '0', '0')
		}))
	});
}

// Caller holds the account gameplay lock. Preserve old generations as purchase receipts.
async function rotateOffers(
	tx: Prisma.TransactionClient,
	userId: string,
	day: Date,
	profiles: readonly DemonShopProfile[],
	offers: readonly { slot: number; generation: number }[]
) {
	const slots = Array.from({ length: dailyOfferCount }, (_, slot) => ({
		slot,
		generation: (offers.find(row => row.slot === slot)?.generation ?? -1) + 1
	}));
	await generateOffers(tx, userId, day, slots, profiles);
}
// These profiles are seeded outside the general pool. Only the account trophy grants access.
const beliusRaces = [RaceEnum.MOUEFFE_DEMON, RaceEnum.PLANAILLE_DEMON, RaceEnum.KABUKI_DEMON];

async function availableProfiles(tx: Prisma.TransactionClient, userId: string) {
	const trophy = await tx.userRewards.findUnique({
		where: { rewardId_userId: { rewardId: Reward.BELIUS, userId } },
		select: { rewardId: true }
	});
	return tx.demonShopProfile.findMany({
		where: {
			OR: [{ enabled: true, raceId: { notIn: beliusRaces } }, { raceId: { in: trophy ? beliusRaces : [] } }]
		},
		orderBy: { raceId: 'asc' }
	});
}

async function refreshAfterTrade(tx: Prisma.TransactionClient, userId: string, day: Date) {
	const profiles = await availableProfiles(tx, userId);
	const offers = await currentOffers(tx, userId, day);
	await rotateOffers(tx, userId, day, profiles, offers);
}

export async function getDemonShop(userId: string, dinozId?: number): Promise<DemonShopInventory> {
	return withUserGameplayTransaction(userId, async tx => {
		if (dinozId === undefined) await assertScroll(tx, userId);
		else await assertAccess(tx, userId, dinozId);
		const profiles = await availableProfiles(tx, userId);
		const profilesByRaceId = new Map(profiles.map(profile => [profile.raceId, profile]));
		if (profiles.length === 0) throw new ExpectedError('demonShop.unavailable', { statusCode: 403 });
		const { label, date } = await currentUtcDay(tx);
		let offers = await currentOffers(tx, userId, date);
		// Also refresh a pre-upgrade shop with a purchased slot, once.
		if (!offers.length || offers.some(offer => offer.invokedDinozId !== null || !profilesByRaceId.has(offer.raceId))) {
			await rotateOffers(tx, userId, date, profiles, offers);
			offers = await currentOffers(tx, userId, date);
		}
		let sacrifice: DemonShopTrade | null = null;
		if (dinozId !== undefined) {
			const target = await tx.dinoz.findFirstOrThrow({
				where: { id: dinozId, userId },
				select: tradeDinozSelect
			});
			const lastTrade = await findLastTrade(tx, dinozId);
			const price = demonSacrificePrices[target.level];
			const sacrificeAt = nextDemonSacrificeDate(lastTrade)?.toISOString();
			if (price !== undefined) {
				sacrifice = {
					...formatTradeDinoz(target, price, lastTrade?.version ?? 0),
					...(sacrificeAt && { sacrificeAt })
				};
			}
		}
		return {
			day: label,
			tickets: await countTickets(tx, userId),
			sacrificed: await listSacrificed(tx, userId),
			sacrifice,
			offers: offers.flatMap(({ id, raceId, display, price }) => {
				const definition = profilesByRaceId.get(raceId);
				if (!definition) return [];
				const { stats, skillIds } = createDemonStartingProfile(definition, display);
				return [
					{
						id,
						raceId,
						display,
						price,
						invoked: false,
						level: stats.level,
						elements: {
							fire: stats.nbrUpFire,
							wood: stats.nbrUpWood,
							water: stats.nbrUpWater,
							lightning: stats.nbrUpLightning,
							air: stats.nbrUpAir
						},
						skillIds
					}
				];
			})
		};
	});
}

export async function sacrificeDinoz(userId: string, dinozId: number, quote: { version: number; price: number }) {
	return withUserGameplayTransaction(userId, async tx => {
		await assertAccess(tx, userId, dinozId);
		const dinoz = await tx.dinoz.findFirstOrThrow({
			where: { id: dinozId, userId },
			select: {
				level: true,
				leaderId: true,
				devourerDefendedId: true,
				followers: { select: { id: true }, take: 1 },
				items: { select: { id: true }, take: 1 },
				concentration: { select: { dinozId: true } },
				DojoTeam: { where: { fighted: false }, select: { id: true }, take: 1 }
			}
		});
		const lastTrade = await findLastTrade(tx, dinozId);
		if ((lastTrade?.version ?? 0) !== quote.version) {
			throw new ExpectedError('demonShop.tradeChanged', { statusCode: 409 });
		}
		if (nextDemonSacrificeDate(lastTrade)) {
			throw new ExpectedError('demonShop.sacrificeWait', { statusCode: 409 });
		}
		if (
			dinoz.leaderId ||
			dinoz.followers.length ||
			dinoz.items.length ||
			dinoz.concentration ||
			dinoz.devourerDefendedId !== null ||
			dinoz.DojoTeam.length
		) {
			throw new ExpectedError('demonShop.cannotSacrifice');
		}
		await assertNotInClanBattle([dinozId], tx);
		await assertNoDemyomCurseTx(tx, userId, 'sell', dinozId);
		await assertDinozNotInActiveTournamentTx(tx, dinozId);
		const price = demonSacrificePrices[dinoz.level];
		if (price === undefined) throw new ExpectedError('demonShop.unknownPrice');
		if (price !== quote.price) throw new ExpectedError('demonShop.tradeChanged', { statusCode: 409 });
		const changed = await tx.dinoz.updateMany({
			where: {
				id: dinozId,
				userId,
				level: dinoz.level,
				state: null,
				placeId: shopPlace,
				life: { gt: 0 },
				leaderId: null,
				followers: { none: {} },
				items: { none: {} },
				concentration: { is: null }
			},
			data: { state: DinozState.sacrificed, stateTimer: null }
		});
		if (changed.count !== 1) throw new ExpectedError('demonShop.tradeChanged', { statusCode: 409 });
		const itemId = Item.DEMON_TICKET;
		await tx.userItems.createMany({ data: { userId, itemId, quantity: 0 }, skipDuplicates: true });
		const credit = await tx.userItems.updateMany({
			where: { userId, itemId, quantity: { lte: maxTickets - price } },
			data: { quantity: { increment: price } }
		});
		if (credit.count !== 1) throw new ExpectedError('demonShop.ticketCapacity');

		const now = new Date();
		await tx.demonShopSacrifice.upsert({
			where: { dinozId },
			create: { dinozId, price, version: 1, changedAt: now },
			update: { price, version: { increment: 1 }, changedAt: now }
		});
		if (!lastTrade) {
			const { date } = await currentUtcDay(tx);
			await refreshAfterTrade(tx, userId, date);
		}
		return { tickets: await countTickets(tx, userId) };
	});
}

export async function recoverSacrificedDinoz(
	userId: string,
	dinozId: number,
	quote: { version: number; price: number }
) {
	return withUserGameplayTransaction(userId, async tx => {
		await assertScroll(tx, userId);
		const sale = await tx.demonShopSacrifice.findFirst({
			where: { dinozId, dinoz: { userId, state: DinozState.sacrificed } },
			select: { price: true, version: true, changedAt: true }
		});
		if (
			!sale ||
			sale.version !== quote.version ||
			sale.price !== quote.price ||
			sale.version % 2 === 0 ||
			!canRecoverDemonSacrifice(sale)
		) {
			throw new ExpectedError('demonShop.tradeChanged', { statusCode: 409 });
		}
		await assertDinozShopCapacity(tx, userId);
		await spendTickets(tx, userId, sale.price);
		await tx.demonShopSacrifice.update({
			where: { dinozId },
			data: { version: { increment: 1 }, changedAt: new Date() }
		});
		const changed = await tx.dinoz.updateMany({
			where: { id: dinozId, userId, state: DinozState.sacrificed },
			data: { state: null, stateTimer: null }
		});
		if (changed.count !== 1) throw new ExpectedError('demonShop.tradeChanged', { statusCode: 409 });
		return { tickets: await countTickets(tx, userId) };
	});
}

export async function invokeDemon(userId: string, offerId: number, dinozId?: number) {
	const result = await withUserGameplayTransaction(userId, async tx => {
		if (dinozId === undefined) await assertScroll(tx, userId);
		else await assertAccess(tx, userId, dinozId);
		const { date } = await currentUtcDay(tx);
		const offer = await tx.demonShopOffer.findFirst({ where: { id: offerId, userId } });
		if (!offer) throw new ExpectedError('demonShop.offerExpired', { statusCode: 404 });
		if (offer.invokedDinozId !== null) return { dinozId: offer.invokedDinozId, created: null };
		const latest = await tx.demonShopOffer.findFirst({
			where: { userId, day: date, slot: offer.slot },
			orderBy: { generation: 'desc' },
			select: { id: true }
		});
		if (offer.day.getTime() !== date.getTime() || latest?.id !== offer.id) {
			throw new ExpectedError('demonShop.offerExpired', { statusCode: 409 });
		}
		const definition = (await availableProfiles(tx, userId)).find(profile => profile.raceId === offer.raceId);
		if (!definition) throw new ExpectedError('demonShop.offerExpired', { statusCode: 404 });
		await assertDinozShopCapacity(tx, userId);
		await spendTickets(tx, userId, offer.price);

		const race = raceList[offer.raceId as RaceEnum];
		const profile = createDemonStartingProfile(definition, offer.display);
		const created = await registerPurchasedDinoz(
			tx,
			userId,
			race,
			offer.display,
			{ ...profile.stats, placeId: shopPlace },
			profile.skillIds
		);
		if (profile.unlockableSkillIds.length) {
			await addMultipleUnlockableSkills(
				profile.unlockableSkillIds.map(skillId => ({ skillId, dinozId: created.id })),
				tx
			);
		}
		const accountSkills = Object.fromEntries(
			profile.learnedSkillIds.flatMap(skillId => {
				const field = uSkillsToPlayerFieldMap.get(skillId);
				return field ? [[field, true]] : [];
			})
		);
		if (Object.keys(accountSkills).length) await tx.user.update({ where: { id: userId }, data: accountSkills });
		await discoverUserSkillsTx(tx, { userId, skillIds: profile.learnedSkillIds });
		await tx.demonShopOffer.update({ where: { id: offer.id }, data: { invokedDinozId: created.id } });
		await refreshAfterTrade(tx, userId, date);
		return { dinozId: created.id, created };
	});
	if (result.created) {
		const dinoz = result.created;
		safeCreateGameLog({
			type: GameLogType.CreateDinoz,
			userId,
			dinozId: dinoz.id,
			dinozNameSnapshot: dinoz.name,
			metadata: { raceId: dinoz.raceId, display: dinoz.display, level: dinoz.level }
		});
	}
	return { dinozId: result.dinozId };
}
