import { Action } from '@dinorpg/core/models/dinoz/dinozActions.js';
import { GatherType } from '@dinorpg/core/models/enums/GatherType.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { gatherListV2 } from '@dinorpg/core/models/gather/gatherListV2.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { useStoredAction } from '../../src/Dinoz/Controller/updateDinoz.controller.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

const POTION = itemList[Item.POTION_IRMA].itemId;
const PLANTS = gatherListV2[GatherType.CUEILLE1].action;
const NEW_ACTION = [Action.ACTION, Action.IRMA, Action.IRMAS, Action.IRMA5, Action.IRMAS5];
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
	userId = (await createTestUser({ name: 'Recolector', withTutorial: false })).id;
	cookie = await createFixturePlayerSession(userId);
	await prisma.userItems.create({ data: { userId, itemId: POTION, quantity: 50 } });
});
afterAll(() => server.close());

const call = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) =>
	server.inject({ method, url: `/api/${url}`, headers: { cookie }, ...(payload ? { payload } : {}) });
const potions = async () => (await prisma.userItems.findFirstOrThrow({ where: { userId, itemId: POTION } })).quantity;
const state = (id: number) =>
	prisma.dinoz.findUniqueOrThrow({ where: { id }, select: { fight: true, gather: true, remaining: true } });

async function gatherer(data: object = {}, leaderId?: number) {
	const dinoz = await createTestDinoz({
		userId,
		canRename: false,
		placeId: PlaceEnum.FOUTAINE_DE_JOUVENCE,
		remaining: 0,
		fight: true,
		gather: true,
		...data
	});
	if (leaderId) await prisma.dinoz.update({ where: { id: dinoz.id }, data: { leaderId } });
	await prisma.dinozSkills.create({ data: { dinozId: dinoz.id, skillId: Skill.CUEILLETTE, state: true } });
	return dinoz.id;
}
async function gatherOnce(id: number) {
	const grid = (await call('GET', `gather/grid/${PLANTS}/${id}`)).json().grid as number[][];
	const x = grid.findIndex(row => row.some(cell => cell !== -1));
	const y = grid[x].findIndex(cell => cell !== -1);
	const answer = await call('PUT', `gather/${id}`, { type: PLANTS, box: [[x, y]] });
	expect(answer.statusCode, answer.body).toBe(200);
}
async function newActionButtons(id: number) {
	const answer = await call('GET', `dinoz/fiche/${id}`);
	expect(answer.statusCode, answer.body).toBe(200);
	return (answer.json().actions as { name: Action }[]).map(a => a.name).filter(name => NEW_ACTION.includes(name));
}

describe('Gathering does not spend the action', () => {
	it.each([0, 4])('keeps the action and offers no new one with %i stored', async remaining => {
		const id = await gatherer({ remaining });
		await gatherOnce(id);

		expect(await state(id)).toEqual({ fight: true, gather: false, remaining });
		expect(await newActionButtons(id)).toEqual([]);
		// Not even with a button left on an old page.
		expect((await call('POST', `dinoz/${id}/irma`)).json().value).toBe(0);
		expect(await state(id)).toEqual({ fight: true, gather: false, remaining });
		expect(await potions()).toBe(50);
	});

	it('gives the gathering back with every action spent out of the five', async () => {
		const id = await gatherer({ fight: false });
		expect((await call('POST', `dinoz/${id}/irma5`)).statusCode).toBe(200);
		let gathered = 0;
		for (let action = 0; action < 5; action++) {
			await gatherOnce(id);
			gathered++;
			await prisma.dinoz.update({ where: { id }, data: { fight: false } });
			await useStoredAction([id]);
		}
		expect(gathered).toBe(5);
		expect(await state(id)).toEqual({ fight: false, gather: false, remaining: 0 });
		expect(await potions()).toBe(45);
		expect(await newActionButtons(id)).toEqual([Action.IRMA, Action.IRMA5]);
	});

	it('does not charge a member of the group that only gathered', async () => {
		const leader = await gatherer({ fight: false, remaining: 2 });
		const follower = await gatherer({ gather: false, remaining: 3 }, leader);
		await call('POST', `dinoz/${leader}/irma`);
		expect(await state(leader)).toEqual({ fight: true, gather: true, remaining: 1 });
		expect(await state(follower)).toEqual({ fight: true, gather: false, remaining: 3 });
	});

	it('stores the five whole actions for whoever only gathered', async () => {
		const leader = await gatherer({ fight: false });
		const follower = await gatherer({ gather: false }, leader);
		expect((await call('POST', `dinoz/${leader}/irma5`)).statusCode).toBe(200);
		expect(await state(leader)).toEqual({ fight: true, gather: true, remaining: 4 });
		expect(await state(follower)).toEqual({ fight: true, gather: false, remaining: 5 });
		expect(await potions()).toBe(40);
	});

	it('keeps the inventory potion while the Dinoz can still act', async () => {
		const id = await gatherer({ gather: false });
		const refused = await call('GET', `inventory/${id}/${POTION}`);
		expect(refused.statusCode).toBe(400);
		expect(refused.body).toContain('actionAvailable');
		expect(await potions()).toBe(50);

		await prisma.dinoz.update({ where: { id }, data: { fight: false } });
		expect((await call('GET', `inventory/${id}/${POTION}`)).statusCode).toBe(200);
		expect(await state(id)).toEqual({ fight: true, gather: true, remaining: 0 });
		expect(await potions()).toBe(49);
	});
});
