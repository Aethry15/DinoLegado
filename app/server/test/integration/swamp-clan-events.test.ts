import { randomUUID } from 'node:crypto';

import type { DinozFiche } from '@dinorpg/core/models/dinoz/dinozFiche.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import type { FightResult } from '@dinorpg/core/models/fight/fightResult.js';
import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ACCESS_TOKEN_COOKIE } from '../../src/config/cookie.js';
import gameConfig from '../../src/config/game.config.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { createAccountSessionTx } from '../../src/User/Service/accountSession.service.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

const floodedDay = new Date(2026, 11, 17, 12);
const foggyDay = new Date(2026, 11, 16, 12);
const at = (seconds: number) => new Date(floodedDay.getTime() + seconds * 1_000);
const inFog = (seconds: number) => new Date(foggyDay.getTime() + seconds * 1_000);
const swamp = PlaceEnum.MARAIS_COLLANT;
const exit = PlaceEnum.CHUTES_MUTANTES;
const world = { ...gameConfig.world };
let server: FastifyInstance;

beforeAll(async () => {
	gameConfig.world.clanChampionshipEnabled = true;
	gameConfig.world.disableSwampMovementBlock = false;
	gameConfig.world.disableSwampFightRules = true;
	server = await buildServer({ startBackgroundJobs: false });
	await server.ready();
});

beforeEach(async () => {
	await cleanDatabase();
	await prisma.secret.create({ data: { key: 'itinerant', value: String(PlaceEnum.NOWHERE) } });
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(at(0));
});

afterEach(() => vi.useRealTimers());

afterAll(async () => {
	Object.assign(gameConfig.world, world);
	await server.close();
});

async function swimmer(placeId: PlaceEnum = swamp) {
	const user = await createTestUser({ withTutorial: false });
	const dinoz = await createTestDinoz({
		userId: user.id,
		canRename: false,
		placeId,
		level: 40,
		life: 10_000,
		maxLife: 10_000,
		nbrUpFire: 500,
		nbrUpWood: 500,
		nbrUpWater: 500,
		nbrUpLightning: 500,
		nbrUpAir: 500
	});
	const token = await prisma.$transaction(tx => createAccountSessionTx(tx, user.id));
	const cookies = { [ACCESS_TOKEN_COOKIE]: token };
	return {
		dinozId: dinoz.id,
		place: async () => (await prisma.dinoz.findUniqueOrThrow({ where: { id: dinoz.id } })).placeId,
		fiche: async () => {
			const response = await server.inject({ method: 'GET', url: '/api/dinoz/fiche/' + dinoz.id, cookies });
			expect(response.statusCode, response.body).toBe(200);
			return response.json<DinozFiche>();
		},
		fight: () =>
			server.inject({
				method: 'PUT',
				url: '/api/fight/' + dinoz.id,
				cookies,
				payload: { dinozId: dinoz.id, operationId: randomUUID() }
			}),
		move: (placeId: PlaceEnum = exit) =>
			server.inject({ method: 'PUT', url: '/api/dinoz/move', cookies, payload: { dinozId: dinoz.id, placeId } })
	};
}

async function assertBlocked(player: Awaited<ReturnType<typeof swimmer>>) {
	expect((await player.fiche()).swampMovementBlocked).toBe(true);
	const response = await player.move();
	expect(response.statusCode, response.body).toBe(400);
	expect(response.json()).toMatchObject({ code: 'noMovement' });
	expect(await player.place()).toBe(swamp);
}

async function assertPassage(player: Awaited<ReturnType<typeof swimmer>>) {
	expect((await player.fiche()).swampMovementBlocked).toBe(false);
	const response = await player.move();
	expect(response.statusCode, response.body).toBe(200);
	expect(await player.place()).toBe(exit);
}

async function openWar(startAt: Date, endAt: Date) {
	const left = await createTestUser({ withTutorial: false });
	const right = await createTestUser({ withTutorial: false });
	const leftClan = await prisma.clan.create({ data: { name: 'Izquierda QA', leaderId: left.id, langs: [] } });
	const rightClan = await prisma.clan.create({ data: { name: 'Derecha QA', leaderId: right.id, langs: [] } });
	return prisma.clanBattle.create({
		data: {
			leftClanId: leftClan.id,
			rightClanId: rightClan.id,
			placeId: PlaceEnum.DINOVILLE,
			theme: 'classic',
			obstacles: [],
			startAt,
			endAt,
			lastCountAt: startAt
		}
	});
}

describe('Sticky Swamp during clan events', () => {
	it('opens from the start of championship registration through the final and closes when it ends', async () => {
		const championship = await prisma.clanChampionship.create({
			data: { registrationAt: at(1), registrationEndAt: at(2), startAt: at(3) }
		});
		await assertBlocked(await swimmer());

		vi.setSystemTime(at(1));
		const registeredPassage = await swimmer();
		const gated = await registeredPassage.move(PlaceEnum.MINES_DE_CORAIL);
		expect(gated.statusCode, gated.body).toBe(400);
		expect(gated.json()).toMatchObject({ code: 'missingStatus' });
		await assertPassage(registeredPassage);

		vi.setSystemTime(at(2));
		await assertPassage(await swimmer());

		vi.setSystemTime(at(3));
		await prisma.clanChampionship.update({ where: { id: championship.id }, data: { phase: 'groups' } });
		await assertPassage(await swimmer());

		vi.setSystemTime(at(5));
		await prisma.clanChampionship.update({ where: { id: championship.id }, data: { phase: 'finals' } });
		await assertPassage(await swimmer());

		vi.setSystemTime(at(6));
		await prisma.clanChampionship.update({
			where: { id: championship.id },
			data: { phase: 'finished', finishedAt: at(6) }
		});
		await assertBlocked(await swimmer());
	});

	it('opens for a standalone war from its start up to its scheduled end, even before settlement runs', async () => {
		await openWar(at(1), at(3));
		await assertBlocked(await swimmer());

		vi.setSystemTime(at(1));
		await assertPassage(await swimmer());

		vi.setSystemTime(at(3));
		await assertBlocked(await swimmer());
	});

	it('preserves normal passage on a day without flooding even with no clan events', async () => {
		vi.setSystemTime(new Date(2026, 11, 18, 12));
		await assertPassage(await swimmer());
	});

	it('allows direct fights and encounters on arrival during clan events, then restores fog', async () => {
		vi.setSystemTime(inFog(0));
		const championship = await prisma.clanChampionship.create({
			data: { registrationAt: inFog(1), registrationEndAt: inFog(2), startAt: inFog(3) }
		});
		await openWar(inFog(4), inFog(6));
		const player = await swimmer();
		const mission = await prisma.dinozMissions.create({
			data: { dinozId: player.dinozId, missionKey: 'kilpir', progression: 1, tracking: 0 }
		});
		expect((await player.fiche()).swampFightBlocked).toBe(true);
		let response = await player.fight();
		expect(response.statusCode, response.body).toBe(400);
		expect(response.json()).toMatchObject({ code: 'noFight' });

		vi.setSystemTime(inFog(1));
		expect((await player.fiche()).swampFightBlocked).toBe(false);
		response = await player.fight();
		expect(response.statusCode, response.body).toBe(200);
		expect(response.json<FightResult>().fighters.length).toBeGreaterThan(1);
		expect((await prisma.dinozMissions.findUniqueOrThrow({ where: { id: mission.id } })).tracking).toBeGreaterThan(0);

		vi.setSystemTime(inFog(5));
		await prisma.clanChampionship.update({
			where: { id: championship.id },
			data: { phase: 'finished', finishedAt: inFog(5) }
		});
		const traveller = await swimmer(exit);
		response = await traveller.move(swamp);
		expect(response.statusCode, response.body).toBe(200);
		expect(response.json<FightResult>().fighters.length).toBeGreaterThan(1);
		expect(await traveller.place()).toBe(swamp);
		expect((await traveller.fiche()).swampFightBlocked).toBe(false);

		vi.setSystemTime(inFog(6));
		const afterWar = await swimmer();
		expect((await afterWar.fiche()).swampFightBlocked).toBe(true);
		response = await afterWar.fight();
		expect(response.statusCode, response.body).toBe(400);
		expect(response.json()).toMatchObject({ code: 'noFight' });
	});
});
