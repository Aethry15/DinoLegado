import { randomInt } from 'node:crypto';

import { raceList } from '@dinorpg/core/models/dinoz/raceList.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { RaceEnum } from '@dinorpg/core/models/enums/Race.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { Reward } from '@dinorpg/core/models/rewards/rewardList.js';
import type { DemonShopInventory } from '@dinorpg/core/models/shop/demonShop.js';
import { demonTicketValue } from '@dinorpg/core/models/shop/demonTicketValues.js';
import { uSkillsToPlayerFieldMap } from '@dinorpg/core/models/skills/skillList.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';

import { type Dinoz, DinozState, GameLogType, type Prisma } from '../../../../prisma/index.js';
import gameConfig from '../../config/game.config.js';
import { addMultipleUnlockableSkills } from '../../Dinoz/Controller/addMultipleSkill.controller.js';
import { getActiveDinozCount, getUserMaxDinoz } from '../../Dinoz/Controller/getActiveDinoz.js';
import { assertNoActiveMtDungeon } from '../../Dungeon/mtDungeonMembership.js';
import { safeCreateGameLog } from '../../Gamelog/Controller/gamelog.controller.js';
import { computeUSkillsForUser } from '../../Level/Controller/applySkillEffect.controller.js';
import { discoverUserSkillsTx } from '../../Skill/Controller/discoveredUserSkills.controller.js';
import { withUserGameplayTransaction } from '../../utils/database/userGameplayLock.js';
import { generateDinozDisplay } from '../../utils/dinoz/displayDinoz.js';
import { assertDinozShopCapacity, registerPurchasedDinoz } from '../Controller/registerPurchasedDinoz.js';
import { createDemonStartingProfile } from './demonStartingProfile.js';

const dailyOfferCount = 6;
const shopPlace = PlaceEnum.CIMETIERE;

export function canAccessDemonShop(
	dinoz: Pick<Dinoz, 'placeId' | 'state'>,
	rewards: readonly { rewardId: number }[]
): boolean {
	return (
		gameConfig.world.activeFeatures.includes('katatombs') &&
		gameConfig.world.activeFeatures.includes('demonShop') &&
		dinoz.placeId === shopPlace &&
		dinoz.state === null &&
		rewards.some(reward => reward.rewardId === Reward.DEMON)
	);
}

async function assertAccess(tx: Prisma.TransactionClient, userId: string, dinozId: number): Promise<void> {
	const dinoz = await tx.dinoz.findFirst({
		where: { id: dinozId, userId, life: { gt: 0 } },
		select: { placeId: true, state: true, leaderId: true }
	});
	const reward = await tx.userRewards.findUnique({
		where: { rewardId_userId: { rewardId: Reward.DEMON, userId } },
		select: { rewardId: true }
	});
	if (!dinoz || !reward || !canAccessDemonShop(dinoz, [reward])) {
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

export async function getDemonShop(userId: string, dinozId: number): Promise<DemonShopInventory> {
	return withUserGameplayTransaction(userId, async tx => {
		await assertAccess(tx, userId, dinozId);
		const profiles = await tx.demonShopProfile.findMany({ where: { enabled: true }, orderBy: { raceId: 'asc' } });
		const profilesByRaceId = new Map(profiles.map(profile => [profile.raceId, profile]));
		if (profiles.length === 0) throw new ExpectedError('demonShop.unavailable', { statusCode: 403 });
		const { label, date } = await currentUtcDay(tx);
		const where = { userId, day: date };
		const findOffers = () => tx.demonShopOffer.findMany({ where, orderBy: { slot: 'asc' } });
		let offers = await findOffers();
		if (offers.length < dailyOfferCount) {
			const occupied = new Set(offers.map(offer => offer.slot));
			const slots = Array.from({ length: dailyOfferCount }, (_, slot) => slot).filter(slot => !occupied.has(slot));
			const dailyProfiles = [...profiles];
			while (dailyProfiles.length < dailyOfferCount) dailyProfiles.push(profiles[randomInt(profiles.length)]);
			for (let index = dailyProfiles.length - 1; index > 0; index--) {
				const other = randomInt(index + 1);
				[dailyProfiles[index], dailyProfiles[other]] = [dailyProfiles[other], dailyProfiles[index]];
			}
			await tx.demonShopOffer.createMany({
				data: dailyProfiles.slice(0, slots.length).map(({ raceId, price }, index) => ({
					...where,
					slot: slots[index],
					raceId,
					display: generateDinozDisplay(raceList[raceId as RaceEnum], '0', '0', '0'),
					price
				}))
			});
			offers = await findOffers();
		}
		const invokedIds = offers.flatMap(offer => (offer.invokedDinozId === null ? [] : [offer.invokedDinozId]));
		const dinoz = await tx.dinoz.findMany({
			where: { userId, id: { in: invokedIds } },
			select: {
				id: true,
				level: true,
				nbrUpFire: true,
				nbrUpWood: true,
				nbrUpWater: true,
				nbrUpLightning: true,
				nbrUpAir: true,
				skills: { select: { skillId: true }, orderBy: { id: 'asc' } }
			}
		});
		const invokedDinoz = new Map(dinoz.map(row => [row.id, row]));
		return {
			day: label,
			tickets: await countTickets(tx, userId),
			...(await getSaleInventory(tx, userId, dinozId, date)),
			offers: offers.flatMap(({ id, raceId, display, price, invokedDinozId }) => {
				const definition = profilesByRaceId.get(raceId);
				if (!definition) return [];
				const purchased = invokedDinozId === null ? undefined : invokedDinoz.get(invokedDinozId);
				const { stats, skillIds } = purchased
					? { stats: purchased, skillIds: purchased.skills.map(skill => skill.skillId) }
					: createDemonStartingProfile(definition, display);
				return [
					{
						id,
						raceId,
						display,
						price,
						invoked: invokedDinozId !== null,
						level: stats.level,
						elements: {
							fire: stats.nbrUpFire,
							wood: stats.nbrUpWood,
							water: stats.nbrUpWater,
							lightning: stats.nbrUpLightning,
							air: stats.nbrUpAir
						},
						skillIds: invokedDinozId === null || purchased ? skillIds : []
					}
				];
			})
		};
	});
}

export async function invokeDemon(userId: string, dinozId: number, offerId: number) {
	const result = await withUserGameplayTransaction(userId, async tx => {
		await assertAccess(tx, userId, dinozId);
		const { date } = await currentUtcDay(tx);
		const offer = await tx.demonShopOffer.findFirst({ where: { id: offerId, userId } });
		if (!offer) throw new ExpectedError('demonShop.offerExpired', { statusCode: 404 });
		if (offer.invokedDinozId !== null) return { dinozId: offer.invokedDinozId, created: null };
		if (offer.day.getTime() !== date.getTime()) {
			throw new ExpectedError('demonShop.offerExpired', { statusCode: 409 });
		}
		const definition = await tx.demonShopProfile.findUnique({
			where: { raceId: offer.raceId, enabled: true }
		});
		if (!definition) throw new ExpectedError('demonShop.offerExpired', { statusCode: 404 });
		await assertDinozShopCapacity(tx, userId);
		const debit = await tx.userItems.updateMany({
			where: { userId, itemId: Item.DEMON_TICKET, quantity: { gte: offer.price } },
			data: { quantity: { decrement: offer.price } }
		});
		if (debit.count !== 1) throw new ExpectedError('demonShop.insufficientTickets');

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

/** Keep one living shop visitor active so a player cannot strand the account.
 * Restrict sales to idle, ungrouped Dinoz physically at the shop.
 * Equipment/active activities must be cleared first; no assets are deleted.
 */
function eligibleSaleWhere(userId: string, visitorId: number): Prisma.DinozWhereInput {
	return {
		userId,
		id: { not: visitorId },
		placeId: shopPlace,
		state: null,
		life: { gt: 0 },
		level: { gte: 1, lte: 80 },
		leaderId: null,
		followers: { none: {} },
		concentration: null,
		surgery: null,
		devourerDefendedId: null,
		items: { none: {} },
		catches: { none: {} },
		missions: { none: { isCompleted: false } },
		marketOffers: { none: { status: 'ONGOING' } },
		DojoTeam: { none: {} },
		TournamentTeam: { none: {} },
		clanBattles: { none: { battle: { finishedAt: null } } },
		mtDungeonRuns: { none: {} },
		demonTicketSale: null
	};
}

async function getSaleInventory(tx: Prisma.TransactionClient, userId: string, visitorId: number, day: Date) {
	const candidates = await tx.dinoz.findMany({
		where: eligibleSaleWhere(userId, visitorId),
		select: { id: true, name: true, level: true, updatedDate: true },
		orderBy: { id: 'asc' }
	});
	const sales = await tx.demonTicketSale.findMany({
		where: { userId, dinoz: { userId, state: DinozState.sacrificed } },
		include: { dinoz: { select: { name: true } } },
		orderBy: { id: 'asc' }
	});
	const refresh = await tx.demonShopDailyRefresh.findUnique({ where: { userId_day: { userId, day } } });
	return {
		saleCandidates: candidates.flatMap(dinoz => {
			const tickets = demonTicketValue(dinoz.level);
			return tickets === undefined
				? []
				: [
						{
							id: dinoz.id,
							name: dinoz.name,
							level: dinoz.level,
							tickets,
							version: dinoz.updatedDate.toISOString()
						}
					];
		}),
		soldDinoz: sales.map(sale => ({
			id: sale.id,
			dinozId: sale.dinozId,
			name: sale.dinoz.name,
			level: sale.level,
			tickets: sale.tickets
		})),
		refreshAvailable: refresh === null
	};
}

async function adjustRanking(tx: Prisma.TransactionClient, userId: string, level: number, direction: 1 | -1) {
	const ranking = await tx.ranking.findUniqueOrThrow({ where: { userId } });
	const count = ranking.dinozCount + direction;
	const points = ranking.points + direction * level;
	if (count < 0 || points < 0) throw new ExpectedError('demonSale.unavailable', { statusCode: 409 });
	await tx.ranking.update({
		where: { userId },
		data: { dinozCount: count, points, average: count > 0 ? Math.round(points / count) : 0 }
	});
}

export async function sellDinozForTickets(userId: string, visitorId: number, targetId: number, version: string) {
	return withUserGameplayTransaction(userId, async tx => {
		await assertAccess(tx, userId, visitorId);
		const [target, day] = await Promise.all([
			tx.dinoz.findFirst({
				where: { AND: [eligibleSaleWhere(userId, visitorId), { id: targetId, updatedDate: new Date(version) }] },
				select: { id: true, level: true, updatedDate: true }
			}),
			currentUtcDay(tx)
		]);
		if (!target) throw new ExpectedError('demonSale.unavailable', { statusCode: 409 });
		await assertNoActiveMtDungeon(userId, [targetId], tx);
		const tickets = demonTicketValue(target.level);
		if (tickets === undefined) throw new ExpectedError('demonSale.unavailable', { statusCode: 409 });
		// Serialize balance updates with an atomic cap check; never truncate a payout.
		await tx.userItems.upsert({
			where: { itemId_userId: { userId, itemId: Item.DEMON_TICKET } },
			create: { userId, itemId: Item.DEMON_TICKET, quantity: 0 },
			update: {}
		});
		const credited = await tx.userItems.updateMany({
			where: {
				userId,
				itemId: Item.DEMON_TICKET,
				quantity: { lte: itemList[Item.DEMON_TICKET].maxQuantity - tickets }
			},
			data: { quantity: { increment: tickets } }
		});
		if (credited.count !== 1) throw new ExpectedError('demonSale.ticketCap', { statusCode: 409 });
		const updated = await tx.dinoz.updateMany({
			where: { AND: [eligibleSaleWhere(userId, visitorId), { id: target.id, updatedDate: target.updatedDate }] },
			data: { state: DinozState.sacrificed, stateTimer: null }
		});
		if (updated.count !== 1) throw new ExpectedError('demonSale.unavailable', { statusCode: 409 });
		await tx.demonTicketSale.create({ data: { userId, dinozId: target.id, level: target.level, tickets } });
		await adjustRanking(tx, userId, target.level, -1);
		await computeUSkillsForUser(userId, tx);
		const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { leader: true, messie: true } });
		if ((await getActiveDinozCount(userId, tx)) > getUserMaxDinoz(user)) {
			throw new ExpectedError('tooManyActiveDinoz', { statusCode: 409 });
		}
		const claimed = await tx.demonShopDailyRefresh.createMany({
			data: [{ userId, day: day.date }],
			skipDuplicates: true
		});
		// Purchased slots/receipts survive. Only available offers are replenished.
		if (claimed.count === 1)
			await tx.demonShopOffer.deleteMany({
				where: { userId, day: day.date, invokedDinozId: null }
			});
		return { tickets, refreshed: claimed.count === 1 };
	});
}

export async function recoverDinozForTickets(userId: string, visitorId: number, receiptId: number) {
	return withUserGameplayTransaction(userId, async tx => {
		await assertAccess(tx, userId, visitorId);
		const receipt = await tx.demonTicketSale.findFirst({
			where: { id: receiptId, userId, dinoz: { userId, state: DinozState.sacrificed } }
		});
		if (!receipt) throw new ExpectedError('demonSale.unavailable', { statusCode: 409 });
		await assertDinozShopCapacity(tx, userId);
		const debit = await tx.userItems.updateMany({
			where: { userId, itemId: Item.DEMON_TICKET, quantity: { gte: receipt.tickets } },
			data: { quantity: { decrement: receipt.tickets } }
		});
		if (debit.count !== 1) throw new ExpectedError('demonShop.insufficientTickets');
		const changed = await tx.dinoz.updateMany({
			where: { id: receipt.dinozId, userId, state: DinozState.sacrificed, level: receipt.level },
			data: { state: null, stateTimer: null, placeId: shopPlace }
		});
		if (changed.count !== 1) throw new ExpectedError('demonSale.unavailable', { statusCode: 409 });
		await tx.demonTicketSale.delete({ where: { id: receipt.id } });
		await adjustRanking(tx, userId, receipt.level, 1);
		await computeUSkillsForUser(userId, tx);
		return { dinozId: receipt.dinozId };
	});
}
