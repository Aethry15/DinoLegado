import { readFileSync } from 'node:fs';

import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { RaceEnum } from '@dinorpg/core/models/enums/Race.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { Reward } from '@dinorpg/core/models/rewards/rewardList.js';
import type { DemonShopInventory, DemonShopRecovery } from '@dinorpg/core/models/shop/demonShop.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import gameConfig from '../../src/config/game.config.js';
import { getActiveDinozCount } from '../../src/Dinoz/Controller/getActiveDinoz.js';
import { getItemMaxQuantity } from '../../src/Inventory/Service/getAllItemsData.service.js';
import { prisma } from '../../src/prisma.js';
import { updatePoints } from '../../src/Ranking/Controller/updatePoints.js';
import buildServer from '../../src/server.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

let server: FastifyInstance;
const activeFeatures = [...gameConfig.world.activeFeatures];
const walletKey = (userId: string) => ({ itemId_userId: { userId, itemId: Item.DEMON_TICKET } });
const quote = (version: number, price = 14) => ({ version, price });

beforeAll(async () => {
	gameConfig.world.activeFeatures = [...new Set([...activeFeatures, 'katatombs', 'demonShop'])];
	server = await buildServer({ startBackgroundJobs: false });
	await server.ready();
});

beforeEach(async () => {
	await cleanDatabase();
	await prisma.secret.create({ data: { key: 'itinerant', value: String(PlaceEnum.NOWHERE) } });
	await prisma.demonShopProfile.upsert({
		where: { raceId: RaceEnum.GORILLOZ_DEMON },
		update: { enabled: true },
		create: {
			raceId: RaceEnum.GORILLOZ_DEMON,
			enabled: true,
			price: 700,
			fire: 1,
			wood: 8,
			water: 1,
			lightning: 1,
			air: 0,
			racialSkillIds: [61111],
			skillRolls: []
		}
	});
});

afterAll(async () => {
	gameConfig.world.activeFeatures = activeFeatures;
	await server.close();
});

async function fixture(level = 10, quantity = 0) {
	const user = await createTestUser();
	const dinoz = await createTestDinoz({ userId: user.id, level, placeId: PlaceEnum.CIMETIERE });
	await prisma.ranking.update({ where: { userId: user.id }, data: { points: level, dinozCount: 1, average: level } });
	await prisma.userRewards.create({ data: { userId: user.id, rewardId: Reward.DEMON } });
	await prisma.userItems.create({ data: { userId: user.id, itemId: Item.DEMON_TICKET, quantity } });
	const cookie = await createFixturePlayerSession(user.id);
	const url = '/api/shop/demon/' + dinoz.id;
	return {
		user,
		dinoz,
		cookie,
		url,
		read: () => server.inject({ method: 'GET', url, headers: { cookie } }),
		action: (action: 'sacrifice' | 'recover', payload: ReturnType<typeof quote>) =>
			server.inject({ method: 'POST', url: url + '/' + action, headers: { cookie }, payload }),
		list: () => server.inject({ method: 'GET', url: '/api/shop/demon/sacrificed', headers: { cookie } })
	};
}

describe('Demon shop sacrifices', () => {
	it('allows direct invocation away from the cemetery but keeps sacrifices local', async () => {
		const player = await fixture(10, 4000);
		const headers = { cookie: player.cookie };
		const url = '/api/shop/demon/offers';
		const preview = () => server.inject({ method: 'GET', url, headers });
		const original = (await player.read()).json<DemonShopInventory>();
		await prisma.dinoz.update({ where: { id: player.dinoz.id }, data: { placeId: PlaceEnum.DINOVILLE } });
		const result = await preview();
		expect(result.statusCode).toBe(200);
		expect(result.headers['cache-control']).toContain('no-store');
		expect(result.json()).toEqual({ ...original, sacrifice: null });
		expect(original.offers).toHaveLength(6);
		expect((await player.read()).statusCode).toBe(403);
		const buy = await server.inject({ method: 'POST', url: player.url + '/buy/' + original.offers[0].id, headers });
		expect(buy.statusCode).toBe(403);
		expect((await preview()).json()).toEqual(result.json());
		expect((await player.action('sacrifice', quote(0))).statusCode).toBe(403);
		const direct = url + '/buy/' + original.offers[0].id;
		expect((await server.inject({ method: 'POST', url: direct })).statusCode).toBe(401);
		const invoke = () => server.inject({ method: 'POST', url: direct, headers });
		const purchased = await invoke();
		expect(purchased.statusCode).toBe(200);
		expect((await invoke()).json()).toEqual(purchased.json());
		const after = (await preview()).json<DemonShopInventory>();
		expect(after.tickets).toBe(original.tickets - original.offers[0].price);
		expect(after.offers).toHaveLength(6);
		expect(after.offers.every(next => !original.offers.some(old => old.id === next.id))).toBe(true);
		await prisma.userRewards.deleteMany({ where: { userId: player.user.id, rewardId: Reward.DEMON } });
		expect((await server.inject({ method: 'POST', url: url + '/buy/' + after.offers[0].id, headers })).statusCode).toBe(
			403
		);
		expect((await preview()).statusCode).toBe(403);
		expect((await server.inject({ method: 'GET', url })).statusCode).toBe(401);
	});

	it.each([
		[RaceEnum.MOUEFFE_DEMON, 600],
		[RaceEnum.PLANAILLE_DEMON, 700],
		[RaceEnum.KABUKI_DEMON, 800]
	])('requires Belius both to see and to buy race %i', async (raceId, price) => {
		const sql = readFileSync('prisma/migrations/20261212000000_demon_shop_race_profiles/migration.sql', 'utf8');
		await prisma.demonShopProfile.deleteMany();
		await prisma.$executeRawUnsafe(sql.slice(sql.indexOf('INSERT INTO')));
		const player = await fixture(10, 3500);
		const trophy = { userId: player.user.id, rewardId: Reward.BELIUS };
		const readShop = async () => (await player.read()).json<DemonShopInventory>();
		const buy = (id: number) =>
			server.inject({ method: 'POST', url: player.url + '/buy/' + id, headers: { cookie: player.cookie } });
		const ordinary = await readShop();
		expect(ordinary.offers).toHaveLength(6);
		expect(ordinary.offers.every(o => [4, 6, 16, 18].includes(o.raceId))).toBe(true);
		// Limit the fixture to five profiles so the random draw must include the target.
		await prisma.demonShopProfile.deleteMany({ where: { enabled: false, raceId: { not: raceId } } });
		await prisma.userRewards.create({ data: trophy });
		await prisma.demonShopOffer.deleteMany({ where: { userId: player.user.id } });
		const special = (await readShop()).offers.find(o => o.raceId === raceId)!;
		expect(special.price).toBe(price);
		await prisma.userRewards.delete({ where: { rewardId_userId: trophy } });
		expect((await buy(special.id)).statusCode).toBe(404);
		expect((await prisma.userItems.findUniqueOrThrow({ where: walletKey(player.user.id) })).quantity).toBe(3500);
		await prisma.userRewards.create({ data: trophy });
		expect((await buy(special.id)).statusCode).toBe(200);
		const after = await readShop();
		expect(after.tickets).toBe(3500 - price);
		expect(after.offers).toHaveLength(6);
		expect(after.offers.some(o => o.raceId === raceId)).toBe(true);
	});

	it('rotates all six once per purchase, rejects stale slots and keeps retries free', async () => {
		const player = await fixture(10, 3500);
		const readShop = async () => (await player.read()).json<DemonShopInventory>();
		const buy = (id: number) =>
			server.inject({ method: 'POST', url: player.url + '/buy/' + id, headers: { cookie: player.cookie } });
		const before = await readShop();
		const first = before.offers[0];
		const [a, b] = await Promise.all([buy(first.id), buy(first.id)]);
		expect(a.statusCode).toBe(200);
		expect(b.statusCode).toBe(200);
		expect(a.json()).toEqual(b.json());
		const after = await readShop();
		expect(after.tickets).toBe(before.tickets - first.price);
		expect(after.offers).toHaveLength(6);
		expect(after.offers.every(o => !o.invoked && !before.offers.some(old => old.id === o.id))).toBe(true);
		expect((await buy(before.offers[1].id)).statusCode).toBe(409);
		expect((await readShop()).offers.map(o => o.id)).toEqual(after.offers.map(o => o.id));
		expect(await prisma.demonShopOffer.count({ where: { userId: player.user.id } })).toBe(12);
		expect((await buy(after.offers[0].id)).statusCode).toBe(200);
		const third = await readShop();
		expect(third.offers).toHaveLength(6);
		expect(third.offers.every(o => !after.offers.some(old => old.id === o.id))).toBe(true);
		expect(third.tickets).toBe(after.tickets - after.offers[0].price);
	});
	it('refreshes a legacy purchase on opening exactly once without charging', async () => {
		const player = await fixture();
		const before = (await player.read()).json<DemonShopInventory>();
		await prisma.demonShopOffer.update({
			where: { id: before.offers[0].id },
			data: { invokedDinozId: player.dinoz.id }
		});
		const after = (await player.read()).json<DemonShopInventory>();
		expect(after.offers).toHaveLength(6);
		expect(after.offers.every(o => !o.invoked && !before.offers.some(old => old.id === o.id))).toBe(true);
		expect(after.tickets).toBe(before.tickets);
		expect((await player.read()).json<DemonShopInventory>().offers).toEqual(after.offers);
	});

	it('pays once for concurrent confirmations and rotates only the first time for each Dinoz', async () => {
		const player = await fixture();
		const anchor = await createTestDinoz({ userId: player.user.id, placeId: PlaceEnum.CIMETIERE });
		await prisma.ranking.update({
			where: { userId: player.user.id },
			data: { points: 11, dinozCount: 2, average: 6 }
		});
		const rank = async () =>
			(
				await server.inject({
					method: 'GET',
					url: '/api/ranking/position/' + player.user.id
				})
			).json<{ points: number; dinozCount: number }>();
		const before = (await player.read()).json<DemonShopInventory>();
		expect(await rank()).toMatchObject({ points: 11, dinozCount: 2 });
		expect(before.offers).toHaveLength(6);
		expect(before.sacrifice?.price).toBe(14);
		const purchased = before.offers[0];
		await prisma.demonShopOffer.update({
			where: { id: purchased.id },
			data: { invokedDinozId: anchor.id }
		});
		const receipts = await Promise.all([player.action('sacrifice', quote(0)), player.action('sacrifice', quote(0))]);
		expect(receipts.filter(response => response.statusCode === 200)).toHaveLength(1);
		expect((await prisma.userItems.findUniqueOrThrow({ where: walletKey(player.user.id) })).quantity).toBe(14);
		expect(await rank()).toMatchObject({ points: 1, dinozCount: 1 });
		expect(await prisma.ranking.findUnique({ where: { userId: player.user.id } })).toMatchObject({ average: 1 });
		const after = await server.inject({
			method: 'GET',
			url: '/api/shop/demon/' + anchor.id,
			headers: { cookie: player.cookie }
		});
		expect(after.statusCode).toBe(200);
		const refreshed = after.json<DemonShopInventory>();
		expect(refreshed.offers).toHaveLength(6);
		expect(refreshed.offers.every(offer => !offer.invoked && !before.offers.some(old => old.id === offer.id))).toBe(
			true
		);
		const retry = await server.inject({
			method: 'POST',
			url: '/api/shop/demon/' + anchor.id + '/buy/' + purchased.id,
			headers: { cookie: player.cookie }
		});
		expect(retry.statusCode).toBe(200);
		expect(retry.json()).toEqual({ dinozId: anchor.id });
		expect((await prisma.userItems.findUniqueOrThrow({ where: walletKey(player.user.id) })).quantity).toBe(14);
		const expired = await server.inject({
			method: 'POST',
			url: '/api/shop/demon/' + anchor.id + '/buy/' + before.offers[1].id,
			headers: { cookie: player.cookie }
		});
		expect(expired.statusCode).toBe(409);
		expect((await player.action('recover', quote(1))).statusCode).toBe(200);
		expect(await rank()).toMatchObject({ points: 11, dinozCount: 2 });
		expect(await prisma.ranking.findUnique({ where: { userId: player.user.id } })).toMatchObject({ average: 6 });
		expect((await player.action('sacrifice', quote(0))).statusCode).toBe(409);
		expect((await player.action('sacrifice', quote(2))).json()).toMatchObject({ code: 'demonShop.sacrificeWait' });
		await prisma.demonShopSacrifice.update({
			where: { dinozId: player.dinoz.id },
			data: { changedAt: new Date(Date.now() - 48 * 60 * 60 * 1000) }
		});
		expect((await player.action('sacrifice', quote(2))).statusCode).toBe(200);
		expect(await rank()).toMatchObject({ points: 1, dinozCount: 1 });
		expect((await player.action('recover', quote(1))).statusCode).toBe(409);
		const noRefresh = await server.inject({
			method: 'GET',
			url: '/api/shop/demon/' + anchor.id,
			headers: { cookie: player.cookie }
		});
		expect(noRefresh.json<DemonShopInventory>().offers.map(offer => offer.id)).toEqual(
			refreshed.offers.map(offer => offer.id)
		);
	});

	it.each([0, 2, 6])('replaces all six slots after %i purchases, keeping the receipts', async count => {
		const player = await fixture();
		const userId = player.user.id;
		const anchor = await createTestDinoz({ userId, placeId: PlaceEnum.CIMETIERE });
		const before = (await player.read()).json<DemonShopInventory>();
		const receipts = [];
		for (const offer of before.offers.slice(0, count)) {
			const owned = await createTestDinoz({ userId });
			receipts.push({ id: offer.id, invokedDinozId: owned.id });
			await prisma.demonShopOffer.update({ where: { id: offer.id }, data: { invokedDinozId: owned.id } });
		}
		expect((await player.action('sacrifice', quote(0))).statusCode).toBe(200);
		const read = await server.inject({
			method: 'GET',
			url: '/api/shop/demon/' + anchor.id,
			headers: { cookie: player.cookie }
		});
		const after = read.json<DemonShopInventory>();
		expect(after.offers).toHaveLength(6);
		expect(new Set([...before.offers, ...after.offers].map(o => o.id)).size).toBe(12);
		expect(after.offers.every(o => !o.invoked)).toBe(true);
		const saved = await prisma.demonShopOffer.findMany({
			where: { userId, invokedDinozId: { not: null } },
			select: { id: true, invokedDinozId: true }
		});
		expect(saved).toHaveLength(count);
		expect(saved).toEqual(expect.arrayContaining(receipts));
	});

	it('recovers the last Dinoz for the exact amount and preserves its skills and progress', async () => {
		const player = await fixture();
		await prisma.dinozSkills.create({ data: { dinozId: player.dinoz.id, skillId: Skill.COLERE } });
		const portrait = {
			id: player.dinoz.id,
			name: player.dinoz.name,
			price: 14,
			display: player.dinoz.display,
			raceId: player.dinoz.raceId,
			life: player.dinoz.life,
			maxLife: player.dinoz.maxLife,
			elements: {
				fire: player.dinoz.nbrUpFire,
				wood: player.dinoz.nbrUpWood,
				water: player.dinoz.nbrUpWater,
				lightning: player.dinoz.nbrUpLightning,
				air: player.dinoz.nbrUpAir
			},
			skillIds: [Skill.COLERE]
		};
		expect((await player.read()).json<DemonShopInventory>().sacrifice).toMatchObject(portrait);
		expect((await player.action('sacrifice', quote(0))).statusCode).toBe(200);
		expect((await player.list()).json<DemonShopRecovery>()).toMatchObject({
			tickets: 14,
			sacrificed: [portrait]
		});
		const otherPlayer = await fixture();
		const unauthorized = await server.inject({
			method: 'POST',
			url: player.url + '/recover',
			headers: { cookie: otherPlayer.cookie },
			payload: quote(1)
		});
		expect(unauthorized.statusCode).toBe(409);
		await expect(prisma.dinoz.update({ where: { id: player.dinoz.id }, data: { state: null } })).rejects.toThrow();
		expect((await player.action('recover', quote(1, 13))).statusCode).toBe(409);
		expect((await player.action('recover', quote(1))).statusCode).toBe(200);
		expect((await player.list()).json<DemonShopRecovery>()).toEqual({ tickets: 0, sacrificed: [] });
		expect(await prisma.dinoz.findUniqueOrThrow({ where: { id: player.dinoz.id } })).toMatchObject({
			id: player.dinoz.id,
			state: null,
			level: player.dinoz.level,
			life: player.dinoz.life,
			placeId: player.dinoz.placeId,
			experience: player.dinoz.experience,
			seed: player.dinoz.seed
		});
	});

	it('removes the sacrifice from the menu, profiles and active capacity until it is recovered', async () => {
		const player = await fixture();
		const frozen = await createTestDinoz({ userId: player.user.id });
		await prisma.dinoz.update({ where: { id: frozen.id }, data: { state: 'frozen' } });
		await prisma.userRewards.create({ data: { userId: player.user.id, rewardId: Reward.PDA } });
		const viewer = await fixture();
		const own = (url: string) => server.inject({ method: 'GET', url, headers: { cookie: player.cookie } });
		const publicProfile = () =>
			server.inject({
				method: 'GET',
				url: '/api/users/' + player.user.id + '/profile',
				headers: { cookie: viewer.cookie }
			});
		const ficheUrl = '/api/dinoz/fiche/' + player.dinoz.id;

		expect(await getActiveDinozCount(player.user.id)).toBe(1);
		expect((await player.action('sacrifice', quote(0))).statusCode).toBe(200);
		expect(await getActiveDinozCount(player.user.id)).toBe(0);
		for (const url of ['/api/dinoz/menu', '/api/dinoz/manage']) {
			const visible = await own(url);
			expect(visible.statusCode).toBe(200);
			expect(visible.json<{ id: number }[]>().map(dino => dino.id)).toEqual([frozen.id]);
		}
		for (const profile of [await own('/api/users/me/profile'), await publicProfile()]) {
			expect(profile.statusCode).toBe(200);
			expect(profile.json<{ dinoz: { id: number }[] }>().dinoz.map(dino => dino.id)).toEqual([frozen.id]);
		}
		const hidden = await own(ficheUrl);
		expect(hidden.statusCode).toBe(404);
		expect(hidden.json()).toMatchObject({ code: 'dinozSacrificed' });
		expect((await player.action('recover', quote(1))).statusCode).toBe(200);
		expect(await getActiveDinozCount(player.user.id)).toBe(1);
		expect((await own(ficheUrl)).statusCode).toBe(200);
		expect((await publicProfile()).json<{ dinoz: { id: number }[] }>().dinoz.map(dino => dino.id)).toEqual(
			expect.arrayContaining([player.dinoz.id, frozen.id])
		);
	});

	it.each([
		[52, 710],
		[53, 768],
		[56, 969],
		[63, 1662],
		[65, 1938],
		[66, 2092],
		[67, 2259],
		[68, 2438],
		[69, 2632]
	])('quotes, pays and recovers a level %i Dinoz at %i tickets', async (level, price) => {
		const player = await fixture(level);
		expect((await player.read()).json().sacrifice?.price).toBe(price);
		expect((await player.action('sacrifice', quote(0, price))).statusCode).toBe(200);
		expect((await prisma.userItems.findUnique({ where: walletKey(player.user.id) }))?.quantity).toBe(price);
		expect((await player.action('recover', quote(1, price))).statusCode).toBe(200);
		expect((await prisma.userItems.findUnique({ where: walletKey(player.user.id) }))?.quantity ?? 0).toBe(0);
	});

	it.each([
		[7593, 8113],
		[11480, 12000]
	])('credits a level 48 sale from %i to %i', async (start, end) => {
		const player = await fixture(48, start);
		for (const shopKeeper of [true, false])
			expect(getItemMaxQuantity({ shopKeeper, rewards: [] }, itemList[Item.DEMON_TICKET])).toBe(12000);
		const response = await player.action('sacrifice', quote(0, 520));
		expect(response.statusCode, response.body).toBe(200);
		expect((await prisma.userItems.findUniqueOrThrow({ where: walletKey(player.user.id) })).quantity).toBe(end);
	});
	it('rejects a sale that exceeds the ticket cap or has no verified price', async () => {
		const full = await fixture(10, 11_987);
		const missing = await fixture(71);
		expect((await full.action('sacrifice', quote(0))).statusCode).toBe(400);
		expect((await missing.action('sacrifice', quote(0))).statusCode).toBe(400);
		expect((await prisma.userItems.findUniqueOrThrow({ where: walletKey(full.user.id) })).quantity).toBe(11_987);
		expect(await prisma.demonShopSacrifice.count()).toBe(0);
		expect(await prisma.dinoz.count({ where: { state: 'sacrificed' } })).toBe(0);
		expect(await prisma.ranking.findUnique({ where: { userId: full.user.id } })).toMatchObject({
			points: 10,
			dinozCount: 1,
			average: 10
		});
	});

	it('restores exactly the points withheld on legacy rankings that have fewer points than the level', async () => {
		const player = await fixture();
		const where = { userId: player.user.id };
		await prisma.ranking.update({ where, data: { points: 3, dinozCount: 1, average: 3 } });
		expect((await player.action('sacrifice', quote(0))).statusCode).toBe(200);
		expect(await prisma.ranking.findUnique({ where })).toMatchObject({ points: 0, dinozCount: 0, average: 0 });
		expect((await player.action('recover', quote(1))).statusCode).toBe(200);
		expect(await prisma.ranking.findUnique({ where })).toMatchObject({ points: 3, dinozCount: 1, average: 3 });
	});

	it('preserves simultaneous points earned by another active Dinoz', async () => {
		const player = await fixture();
		const where = { userId: player.user.id };
		await createTestDinoz({ userId: player.user.id, level: 30 });
		await prisma.ranking.update({ where, data: { points: 40, dinozCount: 2, average: 20 } });
		const [sale] = await Promise.all([player.action('sacrifice', quote(0)), updatePoints(player.user.id, 1)]);
		expect(sale.statusCode).toBe(200);
		expect(await prisma.ranking.findUnique({ where })).toMatchObject({ points: 31, dinozCount: 1, average: 31 });
		expect((await player.action('recover', quote(1))).statusCode).toBe(200);
		expect(await prisma.ranking.findUnique({ where })).toMatchObject({ points: 41, dinozCount: 2, average: 21 });
	});
});
