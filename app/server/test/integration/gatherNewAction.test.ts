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

describe('Gathering can be done again with a new action, without fighting', () => {
	it.each([
		{ remaining: 0, buttons: [Action.IRMA, Action.IRMA5], left: 0, potionsLeft: 49 },
		{ remaining: 4, buttons: [Action.ACTION], left: 3, potionsLeft: 50 }
	])('gives the gathering back with $remaining stored', async ({ remaining, buttons, left, potionsLeft }) => {
		const id = await gatherer({ remaining });
		await gatherOnce(id);
		// The move or fight is still there: gathering has not spent it.
		expect(await state(id)).toEqual({ fight: true, gather: false, remaining });
		expect(await newActionButtons(id)).toEqual(buttons);

		expect((await call('POST', `dinoz/${id}/irma`)).statusCode).toBe(200);
		expect(await state(id)).toEqual({ fight: true, gather: true, remaining: left });
		expect(await potions()).toBe(potionsLeft);
		await gatherOnce(id);
	});

	it('offers nothing and charges nothing while neither has been used', async () => {
		const id = await gatherer({ remaining: 4 });
		expect(await newActionButtons(id)).toEqual([]);
		expect((await call('POST', `dinoz/${id}/irma`)).json().value).toBe(0);
		expect(await state(id)).toEqual({ fight: true, gather: true, remaining: 4 });
		expect(await potions()).toBe(50);
	});

	it('gathers five times in a row with five potions', async () => {
		const id = await gatherer({ gather: false });
		expect((await call('POST', `dinoz/${id}/irma5`)).statusCode).toBe(200);
		for (let action = 0; action < 5; action++) {
			if (action > 0) await call('POST', `dinoz/${id}/irma`);
			await gatherOnce(id);
		}
		expect(await state(id)).toEqual({ fight: true, gather: false, remaining: 0 });
		expect(await potions()).toBe(45);
	});

	it('still gives the gathering back after a fight', async () => {
		const id = await gatherer({ remaining: 1 });
		await gatherOnce(id);
		await prisma.dinoz.update({ where: { id }, data: { fight: false } });
		await useStoredAction([id]);
		expect(await state(id)).toEqual({ fight: true, gather: true, remaining: 0 });
	});

	it('offers the group a new action when only the leader gathered, and charges only the leader', async () => {
		const leader = await gatherer({ gather: false });
		const follower = await gatherer({}, leader);
		expect(await newActionButtons(leader)).toEqual([Action.IRMAS, Action.IRMAS5]);
		expect((await call('POST', `dinoz/${leader}/irma`)).statusCode).toBe(200);
		expect(await state(leader)).toEqual({ fight: true, gather: true, remaining: 0 });
		expect(await state(follower)).toEqual({ fight: true, gather: true, remaining: 0 });
		expect(await potions()).toBe(49);
	});

	it('lets a follower that gathered take its own new action', async () => {
		const leader = await gatherer();
		const follower = await gatherer({ gather: false }, leader);
		expect(await newActionButtons(follower)).toEqual([Action.IRMA, Action.IRMA5]);
		expect((await call('POST', `dinoz/${follower}/irma`)).statusCode).toBe(200);
		expect(await state(follower)).toEqual({ fight: true, gather: true, remaining: 0 });
		expect(await potions()).toBe(49);
	});

	it('uses the inventory potion after gathering, and keeps it when it would give nothing', async () => {
		const id = await gatherer({ gather: false });
		expect((await call('GET', `inventory/${id}/${POTION}`)).statusCode).toBe(200);
		expect(await state(id)).toEqual({ fight: true, gather: true, remaining: 0 });
		expect(await potions()).toBe(49);

		const refused = await call('GET', `inventory/${id}/${POTION}`);
		expect(refused.statusCode).toBe(400);
		expect(refused.body).toContain('actionAvailable');
		expect(await potions()).toBe(49);
	});
});
