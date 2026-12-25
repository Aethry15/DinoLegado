import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { Item } from '@dinorpg/core/models/items/itemList.js';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { createAuthCookie, createTestUser } from '../helpers/auth.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';

let server: FastifyInstance;
beforeAll(async () => {
	server = await buildServer({ startBackgroundJobs: false });
	await server.ready();
});
beforeEach(async () => {
	await cleanDatabase();
	await prisma.secret.create({ data: { key: 'itinerant', value: String(PlaceEnum.NOWHERE) } });
});
afterAll(async () => server.close());

it.each([
	[1, 100],
	[30, 387],
	[1, 123]
])('keeps level %i and resets %i XP when rice is consumed', async (level, experience) => {
	const user = await createTestUser({ withTutorial: false });
	const { id } = await createTestDinoz({ userId: user.id, level, experience, canRename: false, name: 'Before' });
	const headers = { cookie: createAuthCookie(server, user) };
	const itemId = Item.AMNESIC_RICE;
	await prisma.userItems.create({ data: { userId: user.id, itemId, quantity: 2 } });
	async function check(name: string, canRename: boolean, expectedXP: number) {
		const expected = { name, level, experience: expectedXP };
		const stored = () =>
			prisma.dinoz.findUniqueOrThrow({
				where: { id },
				select: { level: true, experience: true, name: true, canRename: true }
			});
		expect(await stored()).toEqual({ ...expected, canRename });
		const fiche = await server.inject({ method: 'GET', url: '/api/dinoz/fiche/' + id, headers });
		expect(fiche.statusCode, fiche.body).toBe(200);
		expect(fiche.json()).toMatchObject(expected);
		expect(await stored()).toEqual({ ...expected, canRename });
	}
	await check('Before', false, experience);
	const use = await server.inject({ method: 'GET', url: '/api/inventory/' + id + '/' + itemId, headers });
	expect(use.statusCode, use.body).toBe(200);
	await check('?', true, 0);
	const rename = await server.inject({
		method: 'PUT',
		url: '/api/dinoz/setname/' + id,
		headers,
		payload: { name: 'After' }
	});
	expect(rename.statusCode, rename.body).toBe(200);
	await check('After', false, 0);
	expect(await prisma.userItems.findFirst({ where: { userId: user.id, itemId } })).toMatchObject({ quantity: 1 });
});
