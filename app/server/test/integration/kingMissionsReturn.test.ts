import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { Item } from '@dinorpg/core/models/items/itemList.js';
import { guideMichelMissions } from '@dinorpg/core/models/missions/data/guideMichel.missions.js';
import { kingMissions } from '@dinorpg/core/models/missions/data/king.missions.js';
import {
	NPC_MISSIONS_ACCOUNT_POTIONS,
	npcMissionsDinozPotions
} from '@dinorpg/core/models/missions/npcMissionRewards.js';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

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
	userId = (await createTestUser({ name: 'Mensajero', withTutorial: false })).id;
	cookie = await createFixturePlayerSession(userId);
});
afterAll(() => server.close());

const complete = (id: number) =>
	server.inject({
		method: 'POST',
		url: `/api/missions/dinoz/${id}/mission/action/complete`,
		headers: { cookie },
		payload: { trigger: 'manual' }
	});

describe('The Captain missions are handed in at the castle', () => {
	it.each(kingMissions.map(m => [m.key, m] as const))('%s', async (missionKey, definition) => {
		const dinoz = await createTestDinoz({ userId, canRename: false, level: 60, placeId: PlaceEnum.DINOVILLE });
		const xp = async () => (await prisma.dinoz.findUniqueOrThrow({ where: { id: dinoz.id } })).experience;
		const before = await xp();
		await prisma.dinozMissions.create({
			data: { dinozId: dinoz.id, missionKey, progression: definition.goals.length - 1, tracking: 0 }
		});
		const saved = () => prisma.dinozMissions.findFirstOrThrow({ where: { dinozId: dinoz.id, missionKey } });

		expect((await complete(dinoz.id)).statusCode).toBe(400);
		expect((await saved()).isCompleted).toBe(false);
		expect(await xp()).toBe(before);

		await prisma.dinoz.update({ where: { id: dinoz.id }, data: { placeId: PlaceEnum.CHATEAU_DE_DINOVILLE } });
		const done = await complete(dinoz.id);
		expect(done.statusCode, done.body).toBe(200);
		expect((await saved()).isCompleted).toBe(true);
	});

	it('gives the potions of the whole list when the last one is handed in', async () => {
		const dinoz = await createTestDinoz({
			userId,
			canRename: false,
			level: 60,
			placeId: PlaceEnum.CHATEAU_DE_DINOVILLE
		});
		const last = kingMissions.at(-1)!;
		for (const m of kingMissions) {
			await prisma.dinozMissions.create({
				data: {
					dinozId: dinoz.id,
					missionKey: m.key,
					progression: m === last ? m.goals.length - 1 : 0,
					tracking: 0,
					isCompleted: m !== last
				}
			});
		}
		const done = await complete(dinoz.id);
		expect(done.statusCode, done.body).toBe(200);
		const potions = await prisma.userItems.findFirstOrThrow({ where: { userId, itemId: Item.POTION_IRMA } });
		expect(potions.quantity).toBe(NPC_MISSIONS_ACCOUNT_POTIONS + npcMissionsDinozPotions(last.group, 60));
	}, 20_000);
});

describe('Guide Michel gives his own potions, outside the level table', () => {
	it.each([5, 20, 45])('20 to a Dinoz of level %i', async level => {
		const dinoz = await createTestDinoz({ userId, canRename: false, level, placeId: PlaceEnum.DINOVILLE });
		const last = guideMichelMissions.at(-1)!;
		for (const { key } of guideMichelMissions) {
			await prisma.dinozMissions.create({
				data: { dinozId: dinoz.id, missionKey: key, progression: 0, tracking: 0, isCompleted: key !== last.key }
			});
		}
		await prisma.userItems.create({ data: { userId, itemId: Item.POTION_ANGEL, quantity: 1 } });
		const done = await complete(dinoz.id);
		expect(done.statusCode, done.body).toBe(200);
		const potions = await prisma.userItems.findFirstOrThrow({ where: { userId, itemId: Item.POTION_IRMA } });
		expect(potions.quantity).toBe(NPC_MISSIONS_ACCOUNT_POTIONS + 20);
	});
});
