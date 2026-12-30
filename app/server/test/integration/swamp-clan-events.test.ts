import { randomUUID } from 'node:crypto';

import type { DinozFiche } from '@dinorpg/core/models/dinoz/dinozFiche.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { FighterType } from '@dinorpg/core/models/fight/fighterType.js';
import type { FightResult } from '@dinorpg/core/models/fight/fightResult.js';
import { Reward } from '@dinorpg/core/models/rewards/rewardList.js';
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

async function swimmer({ jersey = false, placeId = swamp }: { jersey?: boolean; placeId?: PlaceEnum } = {}) {
	const user = await createTestUser({ withTutorial: false });
	if (jersey) await prisma.userRewards.create({ data: { userId: user.id, rewardId: Reward.TOUR } });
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
		userId: user.id,
		fight: () =>
			server.inject({
				method: 'PUT',
				url: `/api/fight/${dinoz.id}`,
				cookies,
				payload: { dinozId: dinoz.id, operationId: randomUUID() }
			}),
		place: async () => (await prisma.dinoz.findUniqueOrThrow({ where: { id: dinoz.id } })).placeId,
		movementBlocked: async () => {
			const response = await server.inject({ method: 'GET', url: '/api/dinoz/fiche/' + dinoz.id, cookies });
			expect(response.statusCode, response.body).toBe(200);
			return response.json<DinozFiche>().swampMovementBlocked;
		},
		move: (placeId: PlaceEnum = exit) =>
			server.inject({ method: 'PUT', url: '/api/dinoz/move', cookies, payload: { dinozId: dinoz.id, placeId } })
	};
}

async function assertBlocked(player: Awaited<ReturnType<typeof swimmer>>) {
	expect(await player.movementBlocked()).toBe(true);
	const response = await player.move();
	expect(response.statusCode, response.body).toBe(400);
	expect(response.json()).toMatchObject({ code: 'noMovement' });
	expect(await player.place()).toBe(swamp);
}

async function assertPassage(player: Awaited<ReturnType<typeof swimmer>>) {
	expect(await player.movementBlocked()).toBe(false);
	const response = await player.move();
	expect(response.statusCode, response.body).toBe(200);
	expect(await player.place()).toBe(exit);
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
		const left = await createTestUser({ withTutorial: false });
		const right = await createTestUser({ withTutorial: false });
		const leftClan = await prisma.clan.create({ data: { name: 'Izquierda QA', leaderId: left.id, langs: [] } });
		const rightClan = await prisma.clan.create({ data: { name: 'Derecha QA', leaderId: right.id, langs: [] } });
		await prisma.clanBattle.create({
			data: {
				leftClanId: leftClan.id,
				rightClanId: rightClan.id,
				placeId: PlaceEnum.DINOVILLE,
				theme: 'classic',
				obstacles: [],
				startAt: at(1),
				endAt: at(3),
				lastCountAt: at(1)
			}
		});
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
});

describe("Bao Bob's yellow jersey in the Sticky Swamp", () => {
	const monsters = (body: FightResult) => body.fighters.filter(fighter => fighter.type === FighterType.MONSTER).length;

	it('frees every Dinoz of its account on a flooded day, alone or in a group, and nobody else', async () => {
		await assertBlocked(await swimmer());

		const player = await swimmer({ jersey: true });
		const follower = await createTestDinoz({
			userId: player.userId,
			canRename: false,
			placeId: swamp,
			level: 40,
			life: 10_000,
			maxLife: 10_000
		});
		await prisma.dinoz.update({ where: { id: follower.id }, data: { leaderId: player.dinozId } });
		await assertPassage(player);
		expect((await prisma.dinoz.findUniqueOrThrow({ where: { id: follower.id } })).placeId).toBe(exit);
	});

	it('still asks for what each way out needs', async () => {
		const gated = await (await swimmer({ jersey: true })).move(PlaceEnum.MINES_DE_CORAIL);
		expect(gated.statusCode, gated.body).toBe(400);
		expect(gated.json()).toMatchObject({ code: 'missingStatus' });
	});

	it('finds monsters to fight on a foggy day, where the others find none', async () => {
		vi.setSystemTime(foggyDay);
		const refused = await (await swimmer()).fight();
		expect(refused.statusCode, refused.body).toBe(400);
		expect(refused.json()).toMatchObject({ code: 'noFight' });

		const fought = await (await swimmer({ jersey: true })).fight();
		expect(fought.statusCode, fought.body).toBe(200);
		expect(monsters(fought.json<FightResult>())).toBeGreaterThan(0);
	});

	it('meets monsters when it walks into the fog, where the others meet none', async () => {
		vi.setSystemTime(foggyDay);
		const quiet = await (await swimmer({ placeId: exit })).move(swamp);
		expect(quiet.statusCode, quiet.body).toBe(200);
		expect(monsters(quiet.json<FightResult>())).toBe(0);

		const met = await (await swimmer({ placeId: exit, jersey: true })).move(swamp);
		expect(met.statusCode, met.body).toBe(200);
		expect(monsters(met.json<FightResult>())).toBeGreaterThan(0);
	});
});
