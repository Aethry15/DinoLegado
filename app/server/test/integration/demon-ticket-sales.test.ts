import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { RaceEnum } from '@dinorpg/core/models/enums/Race.js';
import { Item } from '@dinorpg/core/models/items/itemList.js';
import { Reward } from '@dinorpg/core/models/rewards/rewardList.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { DinozState } from '../../../prisma/index.js';
import gameConfig from '../../src/config/game.config.js';
import { prisma } from '../../src/prisma.js';
import { recoverDinozForTickets, sellDinozForTickets } from '../../src/Shop/Service/demonShop.service.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

const originalFeatures = [...gameConfig.world.activeFeatures];

beforeEach(async () => {
	await cleanDatabase();
	gameConfig.world.activeFeatures = [...new Set([...originalFeatures, 'katatombs', 'demonShop'])];
});

afterEach(() => {
	gameConfig.world.activeFeatures = [...originalFeatures];
});

async function setup() {
	const user = await createTestUser();
	await prisma.userRewards.create({ data: { userId: user.id, rewardId: Reward.DEMON } });
	const visitor = await createTestDinoz({ userId: user.id, placeId: PlaceEnum.CIMETIERE });
	const first = await createTestDinoz({ userId: user.id, placeId: PlaceEnum.CIMETIERE, level: 50 });
	const second = await createTestDinoz({ userId: user.id, placeId: PlaceEnum.CIMETIERE, level: 80 });
	await prisma.ranking.update({
		where: { userId: user.id },
		data: { dinozCount: 3, points: 131, average: 44 }
	});
	return { user, visitor, first, second };
}

describe('Demon ticket sales', () => {
	it('credits a sale exactly once, preserves acquired offers, and does not renew on subsequent sales or recovery', async () => {
		const { user, visitor, first, second } = await setup();
		const [clock] = await prisma.$queryRaw<{ day: string }[]>`
			SELECT to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day
		`;
		const day = new Date(clock.day + 'T00:00:00.000Z');
		const purchased = await prisma.demonShopOffer.create({
			data: {
				userId: user.id,
				day,
				slot: 0,
				raceId: RaceEnum.WANWAN_DEMON,
				display: visitor.display,
				price: 900,
				invokedDinozId: visitor.id
			}
		});
		const unsold = await prisma.demonShopOffer.create({
			data: {
				userId: user.id,
				day,
				slot: 1,
				raceId: RaceEnum.WANWAN_DEMON,
				display: visitor.display,
				price: 900
			}
		});
		const results = await Promise.allSettled([
			sellDinozForTickets(user.id, visitor.id, first.id, first.updatedDate.toISOString()),
			sellDinozForTickets(user.id, visitor.id, first.id, first.updatedDate.toISOString())
		]);
		expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
		expect(await prisma.demonTicketSale.count({ where: { userId: user.id } })).toBe(1);
		expect(await prisma.demonShopOffer.findUnique({ where: { id: purchased.id } })).not.toBeNull();
		expect(await prisma.demonShopOffer.findUnique({ where: { id: unsold.id } })).toBeNull();
		const replacement = await prisma.demonShopOffer.create({
			data: {
				userId: user.id,
				day,
				slot: 1,
				raceId: RaceEnum.WANWAN_DEMON,
				display: visitor.display,
				price: 900
			}
		});
		const sale = await sellDinozForTickets(user.id, visitor.id, second.id, second.updatedDate.toISOString());
		expect(sale).toEqual({ tickets: 6113, refreshed: false });
		expect(await prisma.demonShopOffer.findUnique({ where: { id: replacement.id } })).not.toBeNull();
		const receipt = await prisma.demonTicketSale.findUniqueOrThrow({ where: { dinozId: first.id } });
		expect(receipt.tickets).toBe(608);
		expect(await prisma.dinoz.findUniqueOrThrow({ where: { id: first.id } })).toMatchObject({
			state: DinozState.sacrificed,
			level: 50,
			userId: user.id
		});
		await recoverDinozForTickets(user.id, visitor.id, receipt.id);
		expect(await prisma.dinoz.findUniqueOrThrow({ where: { id: first.id } })).toMatchObject({ state: null, level: 50 });
		expect(
			await prisma.userItems.findUniqueOrThrow({
				where: { itemId_userId: { itemId: Item.DEMON_TICKET, userId: user.id } }
			})
		).toMatchObject({ quantity: 6113 });
		expect(await prisma.demonShopDailyRefresh.count({ where: { userId: user.id } })).toBe(1);
		expect(await prisma.ranking.findUniqueOrThrow({ where: { userId: user.id } })).toMatchObject({
			points: 51,
			dinozCount: 2,
			average: 26
		});
		const recovered = await prisma.dinoz.findUniqueOrThrow({ where: { id: first.id } });
		const resale = await sellDinozForTickets(user.id, visitor.id, first.id, recovered.updatedDate.toISOString());
		expect(resale).toEqual({ tickets: 608, refreshed: false });
		expect(await prisma.demonShopOffer.findUnique({ where: { id: replacement.id } })).not.toBeNull();
	});
	it('does not mutate the Dino, balance, ranking or refresh marker if the ticket limit would be exceeded', async () => {
		const { user, visitor, second } = await setup();
		await prisma.userItems.create({ data: { userId: user.id, itemId: Item.DEMON_TICKET, quantity: 2000 } });
		await expect(
			sellDinozForTickets(user.id, visitor.id, second.id, second.updatedDate.toISOString())
		).rejects.toThrow();
		expect(await prisma.dinoz.findUniqueOrThrow({ where: { id: second.id } })).toMatchObject({ state: null });
		expect(await prisma.demonTicketSale.count({ where: { userId: user.id } })).toBe(0);
		expect(await prisma.demonShopDailyRefresh.count({ where: { userId: user.id } })).toBe(0);
		expect(
			await prisma.userItems.findUniqueOrThrow({
				where: { itemId_userId: { itemId: Item.DEMON_TICKET, userId: user.id } }
			})
		).toMatchObject({ quantity: 2000 });
		expect(await prisma.ranking.findUniqueOrThrow({ where: { userId: user.id } })).toMatchObject({
			points: 131,
			dinozCount: 3
		});
	});
	it('rejects foreign Dinoz, visitor sales and stale quotes', async () => {
		const { user, visitor, first } = await setup();
		const other = await createTestUser();
		const foreign = await createTestDinoz({ userId: other.id, placeId: PlaceEnum.CIMETIERE });
		await expect(
			sellDinozForTickets(user.id, visitor.id, foreign.id, foreign.updatedDate.toISOString())
		).rejects.toThrow();
		await expect(
			sellDinozForTickets(user.id, visitor.id, visitor.id, visitor.updatedDate.toISOString())
		).rejects.toThrow();
		await expect(sellDinozForTickets(user.id, visitor.id, first.id, new Date(0).toISOString())).rejects.toThrow();
		expect(await prisma.demonTicketSale.count()).toBe(0);
	});
});
