import { DinozStatusId } from '@dinorpg/core/models/dinoz/statusList.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { Ingredient } from '@dinorpg/core/models/ingredients/ingredientList.js';
import { Item } from '@dinorpg/core/models/items/itemList.js';
import { alzaimMissions } from '@dinorpg/core/models/missions/data/alzaim.missions.js';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { advanceDinozMissionOnMove } from '../../src/Mission/Controller/mission.progress.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

const AL = 'al_zaimeur_missions';
let server: FastifyInstance;
let userId: string;
let dinozId: number;
let cookie: string;

beforeAll(async () => {
	server = await buildServer({ startBackgroundJobs: false });
	await server.ready();
});
beforeEach(async () => {
	await cleanDatabase();
	await prisma.secret.create({ data: { key: 'itinerant', value: String(PlaceEnum.DINOVILLE) } });
	userId = (await createTestUser({ name: 'Fiestero', withTutorial: false })).id;
	cookie = await createFixturePlayerSession(userId);
	const strong = { nbrUpFire: 60, nbrUpWood: 60, nbrUpWater: 60, nbrUpLightning: 60, nbrUpAir: 60 };
	dinozId = (
		await createTestDinoz({
			userId,
			canRename: false,
			level: 60,
			life: 3000,
			maxLife: 3000,
			placeId: PlaceEnum.PAPY_JOE,
			...strong
		})
	).id;
	await prisma.userScenario.create({ data: { userId, scenarioKey: 'alzaim', progression: 19 } });
});
afterAll(() => server.close());

async function call(method: 'GET' | 'POST', url: string, payload?: object) {
	const answer = await server.inject({
		method,
		url: `/api/${url}`,
		headers: { cookie },
		...(payload ? { payload } : {})
	});
	expect(answer.statusCode, `${url}: ${answer.body}`).toBe(200);
	return answer.json();
}

const goTo = (placeId: number) => prisma.dinoz.update({ where: { id: dinozId }, data: { placeId, life: 3000 } });
const mission = (missionKey: string) =>
	prisma.dinozMissions.findUniqueOrThrow({ where: { missionKey_dinozId: { missionKey, dinozId } } });
const gold = async () =>
	(await prisma.userWallet.findUniqueOrThrow({ where: { userId_type: { userId, type: 'GOLD' } } })).amount;
const giveShovel = () => prisma.dinozStatus.create({ data: { dinozId, statusId: DinozStatusId.SHOVEL } });
const statuses = async () => (await prisma.dinozStatus.findMany({ where: { dinozId } })).map(s => s.statusId);
const actions = async () => (await call('GET', `dinoz/fiche/${dinozId}`)).actions as { name: string; prop?: string }[];
const alLinks = async () =>
	((await call('POST', `dialog/${AL}/start?dinozId=${dinozId}`)).links as { id: string }[]).map(link => link.id);

/** Acepta la misión y da todos sus pasos por las mismas peticiones que hace el juego. */
async function play(key: string) {
	await call('POST', `missions/dinoz/${dinozId}/mission/${key}/start`);
	for (const [index, goal] of alzaimMissions.find(m => m.key === key)!.goals.entries()) {
		expect((await mission(key)).progression, `${key}: ${goal.type}`).toBe(index);
		switch (goal.type) {
			case 'AT':
				await goTo(goal.place!);
				await prisma.$transaction(tx => advanceDinozMissionOnMove(tx, { dinozId, place: goal.place! }));
				break;
			case 'FIGHT_ACTION': {
				const { fight } = await call('POST', `missions/dinoz/${dinozId}/mission/action/start`, {});
				expect(fight.result).toBe(true);
				break;
			}
			case 'DIG':
				await giveShovel();
				expect(await call('GET', `dinoz/dig/${dinozId}`)).toEqual({
					treasureId: null,
					rewards: [{ type: 'mission', messageKey: goal.messageKey }]
				});
				break;
			case 'WAIT':
				// Todavía no ha pasado la hora: pedir la ficha no avanza.
				await call('GET', `dinoz/fiche/${dinozId}`);
				expect((await mission(key)).progression).toBe(index);
				await prisma.dinozMissions.updateMany({
					where: { dinozId, missionKey: key },
					data: { updatedAt: new Date(Date.now() - (goal.duration + 5) * 1000) }
				});
				await call('GET', `dinoz/fiche/${dinozId}`);
				break;
			default:
				if ('place' in goal && goal.place != null) await goTo(goal.place);
				await call('POST', `missions/dinoz/${dinozId}/mission/action/complete`, { trigger: 'manual' });
		}
	}
	expect((await mission(key)).isCompleted, key).toBe(true);
}

describe('Misiones de Al Zeimuera', () => {
	it('Al solo sale cuando ha terminado la búsqueda del Mahamuti', async () => {
		expect((await actions()).map(a => a.prop)).toContain(AL);
		await prisma.userScenario.updateMany({ where: { userId, scenarioKey: 'alzaim' }, data: { progression: 18 } });
		expect((await actions()).map(a => a.prop)).not.toContain(AL);
	});

	it('cuenta la fiesta al aceptarla, y deja de hacerlo tras el primer paso', async () => {
		expect(await alLinks()).toEqual(['bu']);
		await call('POST', `missions/dinoz/${dinozId}/mission/fiesta/start`);
		expect(await alLinks()).toEqual(['bu', 'al_zaimeur_fiesta_oui']);
		await prisma.dinozMissions.updateMany({ where: { dinozId }, data: { progression: 1 } });
		expect(await alLinks()).toEqual(['bu']);
	});

	it('se juegan las cinco enteras, con sus recompensas y la de completar la lista de un personaje', async () => {
		await prisma.userIngredients.create({ data: { userId, ingredientId: Ingredient.SILEX_TAILLE, quantity: 3 } });
		const before = await gold();
		const potions = async () =>
			(await prisma.userItems.findFirst({ where: { userId, itemId: Item.POTION_IRMA } }))?.quantity ?? 0;
		const potionsBefore = await potions();
		for (const [key, reward] of [
			['fiesta', 3000],
			['mcrame', 1000],
			['alcool', 1000],
			['minuit', 0],
			['magne', 1000]
		] as const) {
			const earned = await gold();
			await play(key);
			// Los combates también pueden dar (o robar) oro: el de la misión se comprueba en el registro de abajo.
			if (key === 'fiesta' || key === 'alcool' || key === 'minuit') expect((await gold()) - earned, key).toBe(reward);
		}
		expect(await gold()).toBeGreaterThan(before);
		const flints = await prisma.userIngredients.findFirst({
			where: { userId, ingredientId: Ingredient.SILEX_TAILLE }
		});
		expect(flints?.quantity ?? 0).toBe(0);
		// La pala se ha gastado sacando el hielo.
		expect(await statuses()).toContain(DinozStatusId.BROKEN_SHOVEL);
		expect(await statuses()).not.toContain(DinozStatusId.SHOVEL);
		const lists = await prisma.userNpcMissionReward.findMany({ where: { userId }, select: { group: true } });
		expect(lists).toEqual([{ group: 'alzaim' }]);
		expect(await potions()).toBeGreaterThan(potionsBefore);
	}, 90_000);

	it('no deja empezar las siguientes sin las que piden', async () => {
		for (const key of ['mcrame', 'alcool', 'minuit', 'magne']) {
			const answer = await server.inject({
				method: 'POST',
				url: `/api/missions/dinoz/${dinozId}/mission/${key}/start`,
				headers: { cookie }
			});
			expect(answer.statusCode, key).toBe(403);
		}
	});
});

describe('Excavar lo que pide una misión', () => {
	const DIG_STEP = alzaimMissions.find(m => m.key === 'alcool')!.goals.findIndex(goal => goal.type === 'DIG');
	const ICE = { type: 'mission', messageKey: 'missions.alzaim.alcool.ice.text' };
	beforeEach(async () => {
		await prisma.dinozMissions.create({ data: { dinozId, missionKey: 'alcool', progression: DIG_STEP } });
	});
	const dig = () => call('GET', `dinoz/dig/${dinozId}`);

	it('hace falta la pala, y sin ella no avanza', async () => {
		await goTo(PlaceEnum.GORGES_PROFONDES);
		const answer = await server.inject({ method: 'GET', url: `/api/dinoz/dig/${dinozId}`, headers: { cookie } });
		expect(answer.statusCode).toBe(400);
		expect((await mission('alcool')).progression).toBe(DIG_STEP);
	});

	it('en otro lugar se excava como siempre y la misión no avanza', async () => {
		await goTo(PlaceEnum.COLLINES_ESCARPEES);
		await giveShovel();
		expect((await dig()).rewards).toMatchObject([{ type: 'gold' }]);
		expect((await mission('alcool')).progression).toBe(DIG_STEP);
	});

	it('el hielo de Don Fuego (nimba2) sale primero; con otra pala, el de Al', async () => {
		await prisma.userScenario.create({ data: { userId, scenarioKey: 'nimba2', progression: 13 } });
		await goTo(PlaceEnum.GORGES_PROFONDES);
		await giveShovel();
		expect(await dig()).toMatchObject({
			treasureId: 'fuego_ice',
			rewards: [{ scenarioKey: 'nimba2', progression: 14 }]
		});
		expect((await mission('alcool')).progression).toBe(DIG_STEP);

		await giveShovel();
		expect(await dig()).toEqual({ treasureId: null, rewards: [ICE] });
		expect((await mission('alcool')).progression).toBe(DIG_STEP + 1);

		// Ya conseguido: la siguiente excavación vuelve a ser normal.
		await giveShovel();
		expect((await dig()).rewards).toMatchObject([{ type: 'gold' }]);
		expect((await mission('alcool')).progression).toBe(DIG_STEP + 1);
	});
});
