/** Ni la lista ni el buscador de clanes enseñan los carteles, y veinte de ellos pueden pesar varios MB: no los mandan. */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

let server: FastifyInstance;

beforeAll(async () => {
	server = await buildServer({ startBackgroundJobs: false });
	await server.ready();
});
beforeEach(cleanDatabase);
afterAll(() => server.close());

it.each(['all/1', 'search/cartel/1'])('GET /api/clan/%s', async path => {
	const leader = await createTestUser();
	const clan = await prisma.clan.create({
		data: { name: 'Clan del cartel', leaderId: leader.id, langs: ['ES'], banner: Buffer.from('cartel') }
	});
	const member = await prisma.clanMember.create({ data: { clanId: clan.id, userId: leader.id } });
	const response = await server.inject({
		method: 'GET',
		url: `/api/clan/${path}`,
		headers: { cookie: await createFixturePlayerSession(leader.id) }
	});
	expect(response.statusCode).toBe(200);
	expect(response.json()).toEqual([
		{
			id: clan.id,
			name: 'Clan del cartel',
			treasureValue: 0,
			creationDate: clan.creationDate.toISOString(),
			leaderId: leader.id,
			languages: ['ES'],
			members: [{ id: member.id }],
			leader: { id: leader.id, name: leader.name }
		}
	]);
});
