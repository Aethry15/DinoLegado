/**
 * Tras casi cada acción, la página solo necesita el oro y los boletos. Esa petición no trae el resto de la cuenta,
 * pero la pone al día igual: si no, quien deja el juego abierto de un día para otro se quedaría sin sus acciones.
 */
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { Item } from '@dinorpg/core/models/items/itemList.js';
import { MINE_GOLD_PER_SHIFT } from '@dinorpg/core/models/mine/mine.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

import { GameLogType } from '../../../prisma/index.js';
import { waitForPendingGameLogs } from '../../src/Gamelog/Controller/gamelog.controller.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

const HOUR_MS = 3_600_000;
let server: FastifyInstance;

beforeAll(async () => {
	server = await buildServer({ startBackgroundJobs: false });
	await server.ready();
});
beforeEach(cleanDatabase);
afterAll(() => server.close());

const request = (path: string, cookie?: string, method: 'GET' | 'POST' = 'GET', payload?: object) =>
	server.inject({ method, url: `/api/${path}`, headers: cookie ? { cookie } : {}, ...(payload ? { payload } : {}) });

it('da el oro y los boletos de la cuenta, y nada más', async () => {
	const user = await createTestUser();
	await prisma.userWallet.update({ where: { userId_type: { userId: user.id, type: 'GOLD' } }, data: { amount: 1234 } });
	await prisma.userWallet.update({
		where: { userId_type: { userId: user.id, type: 'TREASURE_TICKET' } },
		data: { amount: 56 }
	});
	const cookie = await createFixturePlayerSession(user.id);
	const wallet = await request('users/me/wallet', cookie);
	expect(wallet.statusCode).toBe(200);
	expect(wallet.json()).toEqual({ gold: 1234, treasureTicket: 56 });
	expect((await request('users/me', cookie)).json()).toMatchObject({ gold: 1234, treasureTicket: 56 });
});

it('pide sesión', async () => {
	expect((await request('users/me/wallet')).statusCode).toBe(401);
});

it.each(['users/me', 'users/me/wallet'])('%s pone la cuenta al día, una sola vez', async path => {
	const user = await createTestUser({ withTutorial: false });
	const cookie = await createFixturePlayerSession(user.id);
	const hurt = await createTestDinoz({ userId: user.id, life: 20, remaining: 0 });
	await prisma.dinozItems.create({ data: { dinozId: hurt.id, itemId: Item.TIK_BRACELET } });
	const miner = await createTestDinoz({
		userId: user.id,
		canRename: false,
		level: 20,
		placeId: PlaceEnum.MINES_DE_CORAIL
	});
	await prisma.dinozSkills.create({ data: { dinozId: miner.id, skillId: Skill.ARCHEOLOGUE, state: true } });
	expect((await request(`mine/${miner.id}/start`, cookie, 'POST', { zone: 'iles' })).statusCode).toBe(200);
	// Ayer fue su última visita, y la jornada de la mina acabó hace una hora.
	const yesterday = new Date(Date.now() - 30 * HOUR_MS);
	await prisma.user.update({ where: { id: user.id }, data: { lastLogin: yesterday } });
	await prisma.dinozMine.update({
		where: { dinozId: miner.id },
		data: { shiftEndsAt: new Date(Date.now() - HOUR_MS), leaving: true }
	});
	const account = async () => {
		await waitForPendingGameLogs();
		return {
			gold: (await prisma.userWallet.findFirstOrThrow({ where: { userId: user.id, type: 'GOLD' } })).amount,
			dinoz: await prisma.dinoz.findMany({
				where: { userId: user.id },
				select: { id: true, life: true, remaining: true, state: true },
				orderBy: { id: 'asc' }
			}),
			tickets: (await prisma.userItems.findFirst({ where: { userId: user.id, itemId: Item.DAILY_TICKET } }))?.quantity,
			lastLogin: (await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).lastLogin,
			visits: await prisma.gameLog.findMany({
				where: { userId: user.id, type: GameLogType.PlayerConnected },
				select: { userNameSnapshot: true }
			})
		};
	};
	const before = await account();
	const first = await request(path, cookie);
	expect(first.statusCode).toBe(200);
	const after = await account();
	expect(after.gold).toBeGreaterThanOrEqual(before.gold + MINE_GOLD_PER_SHIFT);
	expect(first.json()).toMatchObject({ gold: after.gold });
	expect(after.dinoz).toEqual([
		{ id: hurt.id, life: 30, remaining: 3, state: null },
		{ id: miner.id, life: 100, remaining: 3, state: null }
	]);
	expect(after.tickets).toBe(1);
	expect(after.lastLogin.getTime()).toBeGreaterThan(yesterday.getTime() + 29 * HOUR_MS);
	expect(after.visits).toEqual([{ userNameSnapshot: user.name }]);

	await request('users/me', cookie);
	await request('users/me/wallet', cookie);
	expect(await account()).toEqual(after);
});

it('la cuenta trae sus Dinos sin las misiones, que ninguna página lee de ahí', async () => {
	const user = await createTestUser();
	const dinoz = await createTestDinoz({ userId: user.id });
	await prisma.dinozMissions.create({ data: { dinozId: dinoz.id, missionKey: 'bob' } });
	const [sent] = (await request('users/me', await createFixturePlayerSession(user.id))).json().dinoz;
	expect(sent).toMatchObject({ id: dinoz.id, life: 100, items: [], followers: [] });
	expect(sent).not.toHaveProperty('missions');
});
