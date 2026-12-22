import type { DinozFiche } from '@dinorpg/core/models/dinoz/dinozFiche.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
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

const fogDay = new Date(2026, 11, 16, 12);
const floodDay = new Date(2026, 11, 17, 12);
const clearDay = new Date(2026, 11, 18, 12);
const presentSwamp = PlaceEnum.MARAIS_COLLANT;
const pastSwamp = PlaceEnum.JMARAI;
const world = { ...gameConfig.world };
let server: FastifyInstance;

beforeAll(async () => {
	server = await buildServer({ startBackgroundJobs: false });
	await server.ready();
});

beforeEach(async () => {
	await cleanDatabase();
	await prisma.secret.create({ data: { key: 'itinerant', value: String(PlaceEnum.NOWHERE) } });
	// Como en producción, pero con la isla publicada.
	Object.assign(gameConfig.world, world, {
		clanChampionshipEnabled: false,
		disableSwampMovementBlock: false,
		disableSwampFightRules: true,
		activeFeatures: [...world.activeFeatures.filter(key => key !== 'jazz'), 'jazz']
	});
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(fogDay);
});

afterEach(() => vi.useRealTimers());

afterAll(async () => {
	Object.assign(gameConfig.world, world);
	await server.close();
});

async function traveler({ place = presentSwamp, levels = [70], fmedal = 15 } = {}) {
	const user = await createTestUser({ withTutorial: false });
	await prisma.userScenario.create({ data: { userId: user.id, scenarioKey: 'fmedal', progression: fmedal } });
	const ids: number[] = [];
	for (const level of levels) {
		const dinoz = await createTestDinoz({
			userId: user.id,
			canRename: false,
			placeId: place,
			level,
			life: 10_000,
			maxLife: 10_000,
			nbrUpFire: 500,
			nbrUpWood: 500,
			nbrUpWater: 500,
			nbrUpLightning: 500,
			nbrUpAir: 500
		});
		if (ids[0]) await prisma.dinoz.update({ where: { id: dinoz.id }, data: { leaderId: ids[0] } });
		ids.push(dinoz.id);
	}
	const token = await prisma.$transaction(tx => createAccountSessionTx(tx, user.id));
	const cookies = { [ACCESS_TOKEN_COOKIE]: token };
	// Cada viaje gasta la acción del día, y sin ella el mapa no ofrece destinos.
	const rest = () => prisma.dinoz.updateMany({ where: { id: { in: ids } }, data: { fight: true } });
	return {
		places: async () =>
			(await prisma.dinoz.findMany({ where: { id: { in: ids } }, orderBy: { id: 'asc' } })).map(dinoz => dinoz.placeId),
		offers: async (target: PlaceEnum) => {
			await rest();
			const response = await server.inject({ method: 'GET', url: '/api/dinoz/fiche/' + ids[0], cookies });
			expect(response.statusCode, response.body).toBe(200);
			return response.json<DinozFiche>().borderPlace.includes(target);
		},
		move: async (placeId: PlaceEnum) => {
			await rest();
			return server.inject({ method: 'PUT', url: '/api/dinoz/move', cookies, payload: { dinozId: ids[0], placeId } });
		}
	};
}

type Traveler = Awaited<ReturnType<typeof traveler>>;

async function assertClosed(player: Traveler) {
	expect(await player.offers(PlaceEnum.GOJAZZ)).toBe(false);
	const response = await player.move(PlaceEnum.GOJAZZ);
	expect(response.statusCode, response.body).toBe(400);
	expect(response.json()).toMatchObject({ code: 'missingStatus' });
	expect(new Set(await player.places())).toEqual(new Set([presentSwamp]));
}

describe('el paso entre el Pantano Pegajoso de hoy y el de la Isla de Jazz', () => {
	it('un grupo entero cruza un día de niebla y vuelve al presente', async () => {
		const player = await traveler({ levels: [70, 72, 80] });
		expect(await player.offers(PlaceEnum.GOJAZZ)).toBe(true);
		const crossed = await player.move(PlaceEnum.GOJAZZ);
		expect(crossed.statusCode, crossed.body).toBe(200);
		expect(await player.places()).toEqual([pastSwamp, pastSwamp, pastSwamp]);

		expect(await player.offers(PlaceEnum.GOMARA)).toBe(true);
		const returned = await player.move(PlaceEnum.GOMARA);
		expect(returned.statusCode, returned.body).toBe(200);
		expect(await player.places()).toEqual([presentSwamp, presentSwamp, presentSwamp]);
	});

	it('no se abre los días sin niebla', async () => {
		vi.setSystemTime(clearDay);
		await assertClosed(await traveler());
	});

	it('no se abre sin el nivel, sin el Templo Celeste o con la isla sin publicar', async () => {
		await assertClosed(await traveler({ levels: [69] }));
		await assertClosed(await traveler({ fmedal: 14 }));
		gameConfig.world.activeFeatures = gameConfig.world.activeFeatures.filter(key => key !== 'jazz');
		await assertClosed(await traveler());
	});

	it('si un seguidor no llega al nivel, no cruza nadie', async () => {
		const player = await traveler({ levels: [70, 69] });
		const response = await player.move(PlaceEnum.GOJAZZ);
		expect(response.statusCode, response.body).toBe(400);
		expect(response.json()).toMatchObject({ code: 'missingStatus' });
		expect(await player.places()).toEqual([presentSwamp, presentSwamp]);
	});

	it('la vuelta funciona cualquier día y aunque la isla se cierre con Dinos dentro', async () => {
		gameConfig.world.activeFeatures = gameConfig.world.activeFeatures.filter(key => key !== 'jazz');
		for (const day of [clearDay, floodDay]) {
			vi.setSystemTime(day);
			const player = await traveler({ place: pastSwamp, fmedal: 0 });
			expect(await player.offers(PlaceEnum.GOMARA)).toBe(true);
			const response = await player.move(PlaceEnum.GOMARA);
			expect(response.statusCode, response.body).toBe(200);
			expect(await player.places()).toEqual([presentSwamp]);
		}
	});

	it('la isla se recorre entera a pie desde el pantano', async () => {
		const player = await traveler({ place: pastSwamp });
		for (const place of [
			PlaceEnum.JMARCH,
			PlaceEnum.JMARAI,
			PlaceEnum.JJUNGL,
			PlaceEnum.JCAVER,
			PlaceEnum.JJUNGL,
			PlaceEnum.JMARAI,
			PlaceEnum.JFOUNT,
			PlaceEnum.JSABIO,
			PlaceEnum.JACADE,
			PlaceEnum.JBURDE,
			PlaceEnum.JMARAI
		]) {
			expect(await player.offers(place)).toBe(true);
			const response = await player.move(place);
			expect(response.statusCode, response.body).toBe(200);
			expect(await player.places()).toEqual([place]);
		}
	});
});
