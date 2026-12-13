import { DinozStatusId } from '@dinorpg/core/models/dinoz/statusList.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { RaceEnum } from '@dinorpg/core/models/enums/Race.js';
import { Item } from '@dinorpg/core/models/items/itemList.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import { getLevelXp } from '@dinorpg/core/utils/dinozUtils.js';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

import gameConfig from '../../src/config/game.config.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

let server: FastifyInstance;
const defaultFeatures = gameConfig.world.activeFeatures.slice();

beforeAll(async () => {
	server = await buildServer({ startBackgroundJobs: false });
	await server.ready();
});

beforeEach(async () => {
	gameConfig.world.activeFeatures = [...defaultFeatures];
	await cleanDatabase();
	await prisma.secret.create({ data: { key: 'itinerant', value: String(PlaceEnum.NOWHERE) } });
});

afterAll(async () => {
	gameConfig.world.activeFeatures = defaultFeatures;
	await server.close();
});

async function fixture() {
	const user = await createTestUser({ withTutorial: false });
	await prisma.ranking.update({ where: { userId: user.id }, data: { dinozCount: 1, points: 80, average: 80 } });
	const dinoz = await createTestDinoz({
		userId: user.id,
		raceId: RaceEnum.PIGMOU,
		level: 80,
		life: 0,
		placeId: PlaceEnum.PAPY_JOE,
		canRename: false
	});
	await prisma.dinozSkills.createMany({
		data: [
			{ dinozId: dinoz.id, skillId: Skill.CELERITE },
			{ dinozId: dinoz.id, skillId: Skill.FOCUS }
		]
	});
	const cookie = await createFixturePlayerSession(user.id);
	const wallet = () =>
		prisma.userWallet.findUniqueOrThrow({ where: { userId_type: { userId: user.id, type: 'GOLD' } } });
	const read = () => server.inject({ method: 'GET', url: `/api/dinoz/fiche/${dinoz.id}`, headers: { cookie } });
	const submit = (skillId = Skill.CELERITE, expectedPrice = 10_000) =>
		server.inject({
			method: 'POST',
			url: `/api/dinoz/renaissance/${dinoz.id}`,
			headers: { cookie },
			payload: { skillId, expectedPrice }
		});
	return { user, dinoz, cookie, wallet, read, submit };
}

it('blocks level 80 rebirth by default, including a direct authenticated request', async () => {
	expect(defaultFeatures).not.toContain('renaissance');
	const { user, dinoz, wallet, read, submit } = await fixture();
	await prisma.dinoz.update({ where: { id: dinoz.id }, data: { renaissanceAuthorizedFor: user.id } });
	const before = await wallet();
	const fiche = await read();
	expect(fiche.statusCode, fiche.body).toBe(200);
	expect(fiche.json()).not.toHaveProperty('renaissance');
	const response = await submit();
	expect(response.statusCode, response.body).toBe(403);
	expect(response.json()).toMatchObject({ code: 'renaissanceDisabled' });
	expect((await wallet()).amount).toBe(before.amount);
	expect(await prisma.dinoz.findUniqueOrThrow({ where: { id: dinoz.id } })).toMatchObject({ level: 80, life: 0 });
});

it('unlocks the choice through Mandragora and keeps exactly one learned skill at level 1', async () => {
	gameConfig.world.activeFeatures.push('renaissance');
	const { user, dinoz, cookie, wallet, read, submit } = await fixture();
	const companion = await createTestDinoz({ userId: user.id, placeId: PlaceEnum.PAPY_JOE });
	await prisma.dinoz.update({ where: { id: dinoz.id }, data: { placeId: PlaceEnum.VILLA, life: 100 } });
	await prisma.dinozStatus.createMany({
		data: [DinozStatusId.BROKEN_LIMIT_3, DinozStatusId.SPECIAL_REINCARNATION].map(statusId => ({
			dinozId: dinoz.id,
			statusId
		}))
	});
	await prisma.userScenario.create({ data: { userId: user.id, scenarioKey: 'nimba2', progression: 52 } });
	const dialog = '/api/dialog/nimba2_mandra_villa';
	const started = await server.inject({
		method: 'POST',
		url: `${dialog}/start?dinozId=${dinoz.id}`,
		headers: { cookie }
	});
	expect(started.statusCode, started.body).toBe(200);
	let phaseId = 'begin';
	for (const link of ['rebirth', 'rebirth2', 'rebirth3', 'rebirth4', 'rebirth5']) {
		const response = await server.inject({
			method: 'POST',
			url: `${dialog}/links/${link}?dinozId=${dinoz.id}`,
			headers: { cookie },
			payload: { phaseId }
		});
		expect(response.statusCode, response.body).toBe(200);
		phaseId = link;
	}
	expect((await submit()).statusCode).toBe(409);
	await prisma.dinoz.update({
		where: { id: dinoz.id },
		data: { placeId: PlaceEnum.PAPY_JOE, life: 0, leaderId: companion.id }
	});
	await prisma.dinozItems.create({ data: { dinozId: dinoz.id, itemId: Item.POTION_IRMA } });
	const currentItem = await prisma.userItems.findUnique({
		where: { itemId_userId: { itemId: Item.POTION_IRMA, userId: user.id } }
	});
	const balance = (await wallet()).amount;
	const offer = await read();
	expect(offer.statusCode, offer.body).toBe(200);
	expect(offer.json().renaissance).toEqual({
		price: 10_000,
		skillIds: expect.arrayContaining([Skill.CELERITE, Skill.FOCUS])
	});
	const response = await submit();
	expect(response.statusCode, response.body).toBe(200);
	const reborn = await prisma.dinoz.findUniqueOrThrow({
		where: { id: dinoz.id },
		include: { skills: true, status: true, items: true }
	});
	expect(reborn).toMatchObject({
		level: 1,
		life: 1,
		placeId: PlaceEnum.DINOVILLE,
		leaderId: null,
		renaissanceAuthorizedFor: null,
		experience: [1, 2, 3, 4, 5, 6, 7, 8, 9].reduce((sum, level) => sum + getLevelXp(level), 0)
	});
	expect(reborn.skills.map(skill => skill.skillId).sort()).toEqual([Skill.CHARGE_CORNUE, Skill.CELERITE].sort());
	expect(reborn.status.map(status => status.statusId).sort()).toEqual(
		[DinozStatusId.REINCARNATION, DinozStatusId.RENAISSANCE].sort()
	);
	expect(reborn.items).toHaveLength(0);
	expect(
		await prisma.userItems.findUniqueOrThrow({
			where: { itemId_userId: { itemId: Item.POTION_IRMA, userId: user.id } }
		})
	).toMatchObject({ quantity: (currentItem?.quantity ?? 0) + 1 });
	expect((await wallet()).amount).toBe(balance - 10_000);
	expect(await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({ renaissanceCount: 1 });
	expect((await submit()).statusCode).toBe(409);
});

it('rejects an unlearned skill or a stale price and charges only once on concurrent confirmation at the cap', async () => {
	gameConfig.world.activeFeatures.push('renaissance');
	const { user, dinoz, wallet, submit } = await fixture();
	await prisma.dinoz.update({ where: { id: dinoz.id }, data: { renaissanceAuthorizedFor: user.id } });
	await prisma.user.update({ where: { id: user.id }, data: { renaissanceCount: 5 } });
	const balance = (await wallet()).amount;
	const invalid = await submit(Skill.REINCARNATION, 50_000);
	expect(invalid.statusCode, invalid.body).toBe(400);
	expect(invalid.json()).toMatchObject({ code: 'renaissanceInvalidSkill' });
	const stale = await submit(Skill.FOCUS, 40_000);
	expect(stale.statusCode, stale.body).toBe(409);
	expect(stale.json()).toMatchObject({ code: 'renaissancePriceChanged' });
	expect((await wallet()).amount).toBe(balance);
	const attempts = await Promise.all([submit(Skill.CELERITE, 50_000), submit(Skill.CELERITE, 50_000)]);
	expect(attempts.map(response => response.statusCode).sort()).toEqual([200, 409]);
	expect((await wallet()).amount).toBe(balance - 50_000);
	expect(await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({ renaissanceCount: 6 });
});
