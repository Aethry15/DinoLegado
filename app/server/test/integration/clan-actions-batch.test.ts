import { Action } from '@dinorpg/core/models/dinoz/dinozActions.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { contributeToClanActionBatch } from '../../src/Clan/Service/clanAction.service.js';
import { getAvailableClanActionsForDinoz } from '../../src/Clan/Service/clanActionDinoz.service.js';
import { ACCESS_TOKEN_COOKIE } from '../../src/config/cookie.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { createAccountSessionTx } from '../../src/User/Service/accountSession.service.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

const IRMA = itemList[Item.POTION_IRMA].itemId;

beforeEach(async () => {
	await cleanDatabase();
});

describe('Clínica: ruta autenticada de ladrillos x10', () => {
	let server: FastifyInstance;
	beforeAll(async () => {
		server = await buildServer({ startBackgroundJobs: false });
		await server.ready();
	});
	afterAll(async () => {
		await server.close();
	});

	it('requiere una sesión y dos solicitudes concurrentes solo gastan el saldo disponible', async () => {
		const { user, clan, dinoz } = await setup({ potions: 10 });
		const request = {
			method: 'POST' as const,
			url: `/api/clan/${clan.id}/actions/hopita/contribute-batch`,
			payload: { dinozId: dinoz.id }
		};
		expect((await server.inject(request)).statusCode).toBe(401);
		expect(await state(user.id, clan.id, dinoz.id)).toMatchObject({ progress: 0, potions: 10 });

		const token = await prisma.$transaction(tx => createAccountSessionTx(tx, user.id));
		const submit = () => server.inject({ ...request, headers: { cookie: `${ACCESS_TOKEN_COOKIE}=${token}` } });
		const responses = await Promise.all([submit(), submit()]);
		expect(responses.map(response => response.statusCode).sort()).toEqual([200, 400]);
		expect(responses.find(response => response.statusCode === 200)?.json()).toMatchObject({
			contributions: 10,
			potions: 10
		});
		expect(await state(user.id, clan.id, dinoz.id)).toMatchObject({ progress: 10, potions: 0 });
	});
});

type TestUser = Awaited<ReturnType<typeof createTestUser>>;

async function setup(options: { potions: number; fight?: boolean; remaining?: number; progress?: number }) {
	const user = await createTestUser({ withTutorial: false });
	const clan = await prisma.clan.create({ data: { name: 'Albañiles', leaderId: user.id, langs: [] } });
	await prisma.clanMember.create({ data: { userId: user.id, clanId: clan.id } });
	await prisma.user.update({ where: { id: user.id }, data: { clanId: clan.id } });
	await prisma.userScenario.create({ data: { userId: user.id, scenarioKey: 'clinik', progression: 6 } });
	if (options.potions > 0)
		await prisma.userItems.create({ data: { userId: user.id, itemId: IRMA, quantity: options.potions } });
	if (options.progress) {
		await prisma.clanActionProgress.create({
			data: { clanId: clan.id, actionKey: 'hopita', progress: options.progress }
		});
	}
	const dinoz = await createTestDinoz({
		userId: user.id,
		placeId: PlaceEnum.CLINIQUE,
		canRename: false,
		fight: options.fight ?? false,
		remaining: options.remaining ?? 0
	});
	return { user, clan, dinoz };
}

/** Llama al servicio, como la ruta POST /clan/:clanId/actions/hopita/contribute-batch. */
async function contributeBatch(user: TestUser, clanId: number, dinozId: number) {
	try {
		const body = await contributeToClanActionBatch(user.id, clanId, 'hopita', dinozId);
		return { statusCode: 200, json: () => body as Record<string, unknown> };
	} catch (error) {
		if (!(error instanceof ExpectedError)) throw error;
		return { statusCode: error.statusCode ?? 400, json: () => ({ code: error.message }) as Record<string, unknown> };
	}
}

async function state(userId: string, clanId: number, dinozId: number) {
	const [potions, dinoz, progress] = await Promise.all([
		prisma.userItems.findFirst({ where: { userId, itemId: IRMA } }),
		prisma.dinoz.findUniqueOrThrow({ where: { id: dinozId }, select: { fight: true, gather: true, remaining: true } }),
		prisma.clanActionProgress.findUnique({ where: { clanId_actionKey: { clanId, actionKey: 'hopita' } } })
	]);
	return { potions: potions?.quantity ?? 0, dinoz, progress: progress?.progress ?? 0 };
}

describe('Clínica: ladrillos x10', () => {
	it('con 10 pociones y el Dino sin acción, pone 10 ladrillos y gasta las 10 pociones', async () => {
		const { user, clan, dinoz } = await setup({ potions: 10 });
		const response = await contributeBatch(user, clan.id, dinoz.id);
		expect(response.statusCode).toBe(200);
		expect(response.json()).toMatchObject({ progress: 10, contributions: 10, potions: 10, remaining: 590 });
		expect(await state(user.id, clan.id, dinoz.id)).toEqual({
			potions: 0,
			dinoz: { fight: false, gather: true, remaining: 0 },
			progress: 10
		});
	});

	it('si el Dino aún tiene su acción, el primer ladrillo no gasta poción', async () => {
		const { user, clan, dinoz } = await setup({ potions: 12, fight: true });
		const response = await contributeBatch(user, clan.id, dinoz.id);
		expect(response.json()).toMatchObject({ contributions: 10, potions: 9 });
		expect(await state(user.id, clan.id, dinoz.id)).toMatchObject({ potions: 3, progress: 10 });
	});

	it('cerca del final solo pone los ladrillos que faltan y solo cobra esos', async () => {
		const { user, clan, dinoz } = await setup({ potions: 10, progress: 596 });
		const response = await contributeBatch(user, clan.id, dinoz.id);
		expect(response.json()).toMatchObject({ contributions: 4, potions: 4, completed: true, progress: 600 });
		expect(await state(user.id, clan.id, dinoz.id)).toMatchObject({ potions: 6, progress: 600 });
		const again = await contributeBatch(user, clan.id, dinoz.id);
		expect(again.statusCode).toBe(409);
	});

	it('sin pociones suficientes no cambia nada', async () => {
		const { user, clan, dinoz } = await setup({ potions: 9 });
		const response = await contributeBatch(user, clan.id, dinoz.id);
		expect(response.statusCode).toBe(400);
		expect(await state(user.id, clan.id, dinoz.id)).toEqual({
			potions: 9,
			dinoz: { fight: false, gather: true, remaining: 0 },
			progress: 0
		});
	});

	it('no sirve con un Dino de otro lugar', async () => {
		const { user, clan, dinoz } = await setup({ potions: 10 });
		await prisma.dinoz.update({ where: { id: dinoz.id }, data: { placeId: PlaceEnum.DINOVILLE } });
		const response = await contributeBatch(user, clan.id, dinoz.id);
		expect(response.statusCode).toBe(409);
		expect(await state(user.id, clan.id, dinoz.id)).toMatchObject({ potions: 10, progress: 0 });
	});

	it('la ficha ofrece x10 solo si alcanzan las pociones', async () => {
		const { user, dinoz } = await setup({ potions: 10 });
		const context = { fight: false, gather: true, remaining: 0 };
		const withTen = await getAvailableClanActionsForDinoz(user.id, dinoz.placeId, { ...context, irmaStock: 10 });
		expect(withTen.map(action => action.name)).toEqual([Action.CLAN_ACTION, Action.CLAN_ACTION_BATCH]);
		expect(withTen[1]!.clanAction?.batch).toMatchObject({ contributions: 10, potions: 10 });
		const withNine = await getAvailableClanActionsForDinoz(user.id, dinoz.placeId, { ...context, irmaStock: 9 });
		expect(withNine.map(action => action.name)).toEqual([Action.CLAN_ACTION]);
	});
});
