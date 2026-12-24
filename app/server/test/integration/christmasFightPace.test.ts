import { randomUUID } from 'node:crypto';

import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { GameEvent } from '@dinorpg/core/models/game/gameEvents.js';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';

import * as gameEvents from '../../src/GameEvent/Service/gameEvent.service.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

vi.unmock('../../src/Events/Service/christmasFightPace.service.js');

let server: FastifyInstance;

beforeAll(async () => {
	server = await buildServer({ startBackgroundJobs: false });
	await server.ready();
});
beforeEach(() => cleanDatabase());
afterAll(() => server.close());

/** Two clicks at once with actions to spare. */
async function doubleClick(placeId: PlaceEnum, christmas: boolean) {
	vi.spyOn(gameEvents, 'getActiveGameEvents').mockReturnValue(christmas ? [{ event: GameEvent.CHRISTMAS }] : []);
	const user = await createTestUser({ withTutorial: false });
	const stats = { level: 20, life: 2_000, maxLife: 2_000, nbrUpFire: 100, fight: true, canRename: false };
	const { id } = await createTestDinoz({ ...stats, userId: user.id, placeId });
	await prisma.dinoz.update({ where: { id }, data: { remaining: 5 } });
	const cookie = await createFixturePlayerSession(user.id);
	const fight = () =>
		server.inject({
			method: 'PUT',
			url: `/api/fight/${id}`,
			headers: { cookie },
			payload: { dinozId: id, operationId: randomUUID() }
		});
	const responses = await Promise.all([fight(), fight()]);
	const { remaining } = await prisma.dinoz.findUniqueOrThrow({ where: { id } });
	return { responses, statuses: responses.map(response => response.statusCode).sort(), remaining };
}

it('grants one of two clicks during the hunt, and the other one costs no action', async () => {
	const { responses, statuses, remaining } = await doubleClick(PlaceEnum.COLLINES_ESCARPEES, true);
	expect(statuses).toEqual([200, 429]);
	expect(responses.find(response => response.statusCode === 429)!.json()).toMatchObject({ code: 'fightTooSoon' });
	expect(remaining).toBe(4);
	expect(await prisma.directFightReceipt.count()).toBe(1);
});

it.each([
	['outside the hunt', PlaceEnum.COLLINES_ESCARPEES, false],
	['on another map', PlaceEnum.PENTES_DE_BASALTE, true]
])('grants both clicks %s', async (_case, placeId, christmas) => {
	const { statuses, remaining } = await doubleClick(placeId, christmas);
	expect(statuses).toEqual([200, 200]);
	expect(remaining).toBe(3);
});
