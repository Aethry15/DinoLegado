import { GatherType } from '@dinorpg/core/models/enums/GatherType.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { gatherListV2 } from '@dinorpg/core/models/gather/gatherListV2.js';
import { Ingredient } from '@dinorpg/core/models/ingredients/ingredientList.js';
import { MARKET_MIN_VALUE } from '@dinorpg/core/models/market/constants.js';
import { kingMissions } from '@dinorpg/core/models/missions/data/king.missions.js';
import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';

import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

const PLANTS = gatherListV2[GatherType.CUEILLE4].action;
let server: FastifyInstance;
let userId: string;
let cookie: string;

beforeAll(async () => {
	server = await buildServer({ startBackgroundJobs: false });
	await server.ready();
});
beforeEach(async () => {
	await cleanDatabase();
	await prisma.secret.create({ data: { key: 'itinerant', value: String(PlaceEnum.DINOVILLE) } });
	userId = (await createTestUser({ name: 'Brote', withTutorial: false })).id;
	cookie = await createFixturePlayerSession(userId);
});
afterEach(() => vi.useRealTimers());
afterAll(() => server.close());

const call = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) =>
	server.inject({ method, url: `/api/${url}`, headers: { cookie }, ...(payload ? { payload } : {}) });

it('gathers the dark sprout of the Captain mission in fake2 without any skill, and gives it', async () => {
	const dinoz = await createTestDinoz({ userId, canRename: false, level: 60, placeId: PlaceEnum.DARK_FAKE_2 });
	const progression = kingMissions.find(m => m.key === 'roid')!.goals.findIndex(g => g.type === 'USE_INGREDIENT');
	await prisma.dinozMissions.create({ data: { dinozId: dinoz.id, missionKey: 'roid', progression, tracking: 0 } });
	const sprouts = async () =>
		(await prisma.userIngredients.findFirst({ where: { userId, ingredientId: Ingredient.POUSSE_SOMBRE } }))?.quantity ??
		0;

	const fiche = await call('GET', `dinoz/fiche/${dinoz.id}`);
	expect((fiche.json().actions as { name: string }[]).map(a => a.name)).toContain(PLANTS);

	// One sprout per grid of 64 boxes: it always comes out before the grid is finished.
	for (let tries = 0; tries < 64 && (await sprouts()) === 0; tries++) {
		await prisma.dinoz.update({ where: { id: dinoz.id }, data: { gather: true } });
		const grid = (await call('GET', `gather/grid/${PLANTS}/${dinoz.id}`)).json().grid as number[][];
		const x = grid.findIndex(row => row.some(cell => cell !== -1));
		const y = grid[x].findIndex(cell => cell !== -1);
		const answer = await call('PUT', `gather/${dinoz.id}`, { type: PLANTS, box: [[x, y]] });
		expect(answer.statusCode, answer.body).toBe(200);
	}
	expect(await sprouts()).toBe(1);

	const given = await call('POST', `missions/dinoz/${dinoz.id}/mission/action/complete`, { trigger: 'manual' });
	expect(given.statusCode, given.body).toBe(200);
	expect(await sprouts()).toBe(0);
	const mission = await prisma.dinozMissions.findFirstOrThrow({ where: { dinozId: dinoz.id } });
	expect(mission.progression).toBe(progression + 1);
}, 60_000);

it('sells the dark sprout to the itinerant merchant on tuesdays', async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-29T15:00:00Z') });
	cookie = await createFixturePlayerSession(userId);
	const dinoz = await createTestDinoz({ userId, canRename: false, level: 60, placeId: PlaceEnum.DINOVILLE });
	await prisma.userIngredients.create({ data: { userId, ingredientId: Ingredient.POUSSE_SOMBRE, quantity: 2 } });

	const sold = await call('PUT', `shop/sellingredient/${dinoz.id}`, {
		ingredients: [{ itemId: Ingredient.POUSSE_SOMBRE, quantity: 1 }]
	});
	expect(sold.statusCode, sold.body).toBe(200);
	expect(sold.json().soldGold).toBe(300);
});

it('puts the dark sprout up for sale at the market', async () => {
	await createTestDinoz({ userId, canRename: false, level: 60, placeId: PlaceEnum.PLACE_DU_MARCHE });
	await prisma.userIngredients.create({ data: { userId, ingredientId: Ingredient.POUSSE_SOMBRE, quantity: 1 } });

	const offer = await call('PUT', 'market', {
		total: MARKET_MIN_VALUE,
		ingredients: [{ ingredientId: Ingredient.POUSSE_SOMBRE, quantity: 1 }]
	});
	expect(offer.statusCode, offer.body).toBe(200);
	expect(await prisma.offer.count({ where: { sellerId: userId } })).toBe(1);
});
