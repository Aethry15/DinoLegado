import type { DinozFiche } from '@dinorpg/core/models/dinoz/dinozFiche.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { ACCESS_TOKEN_COOKIE } from '../../src/config/cookie.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { createAccountSessionTx } from '../../src/User/Service/accountSession.service.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

const WAY_BACK = [
	PlaceEnum.PONT,
	PlaceEnum.PORTE_DE_NIVEAU_SUPERIEUR,
	PlaceEnum.CITE_ARBORIS,
	PlaceEnum.LAC_CELESTE,
	PlaceEnum.AILE_OUEST_DU_DRAGON,
	PlaceEnum.PRIRANESE
];
let server: FastifyInstance;

beforeAll(async () => {
	server = await buildServer({ startBackgroundJobs: false });
	await server.ready();
});

beforeEach(async () => {
	await cleanDatabase();
	await prisma.secret.create({ data: { key: 'itinerant', value: String(PlaceEnum.NOWHERE) } });
});

afterAll(() => server.close());

async function prisoner(nimba2: number, placeId: PlaceEnum, life: number) {
	const user = await createTestUser({ withTutorial: false });
	const updatedAt = new Date(Date.now() - 6 * 60 * 60 * 1000);
	await prisma.userScenario.createMany({
		data: [
			{ userId: user.id, scenarioKey: 'nimbao', progression: 42, updatedAt },
			{ userId: user.id, scenarioKey: 'nimba2', progression: nimba2, updatedAt }
		]
	});
	const { id } = await createTestDinoz({
		userId: user.id,
		canRename: false,
		placeId,
		level: 50,
		life,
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
		id,
		cookies,
		place: async () => (await prisma.dinoz.findUniqueOrThrow({ where: { id } })).placeId,
		// Cada viaje gasta la acción del día y el combate, vida.
		ready: (data: { placeId?: PlaceEnum } = {}) =>
			prisma.dinoz.update({ where: { id }, data: { fight: true, life: 10_000, ...data } }),
		offers: async () => {
			const response = await server.inject({ method: 'GET', url: `/api/dinoz/fiche/${id}`, cookies });
			expect(response.statusCode, response.body).toBe(200);
			return response.json<DinozFiche>().borderPlace;
		}
	};
}

describe('morir en la prisión de Priranesa', () => {
	it.each([
		[22, 'nimba2_cell'],
		[23, 'nimba2_mandra_cell']
	])('en el paso %i se vuelve andando y la búsqueda sigue', async (step, dialogId) => {
		const player = await prisoner(step, PlaceEnum.PRIRANESE, 0);
		const revived = await server.inject({
			method: 'PUT',
			url: `/api/dinoz/resurrect/${player.id}`,
			cookies: player.cookies
		});
		expect(revived.statusCode, revived.body).toBe(200);
		expect(await player.place()).toBe(PlaceEnum.DINOVILLE);

		// El Flying Broky deja al Dino en la Cabeza de la Isla.
		await player.ready({ placeId: PlaceEnum.TETE_DE_L_ILE });
		for (const placeId of WAY_BACK) {
			await player.ready();
			expect(await player.offers()).toContain(placeId);
			const moved = await server.inject({
				method: 'PUT',
				url: '/api/dinoz/move',
				cookies: player.cookies,
				payload: { dinozId: player.id, placeId }
			});
			expect(moved.statusCode, moved.body).toBe(200);
			expect(await player.place()).toBe(placeId);
		}

		const dialog = await server.inject({
			method: 'POST',
			url: `/api/dialog/${dialogId}/start?dinozId=${player.id}`,
			cookies: player.cookies
		});
		expect(dialog.statusCode, dialog.body).toBe(200);
		await player.ready();
		expect(await player.offers()).toEqual([]);
	});

	it('antes del arresto el Ala Oeste sigue cerrada', async () => {
		const player = await prisoner(21, PlaceEnum.LAC_CELESTE, 10_000);
		expect(await player.offers()).not.toContain(PlaceEnum.AILE_OUEST_DU_DRAGON);
	});
});
