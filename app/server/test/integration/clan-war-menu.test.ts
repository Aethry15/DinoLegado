import type { DinozFiche } from '@dinorpg/core/models/dinoz/dinozFiche.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';

import gameConfig from '../../src/config/game.config.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

/*
 * The castles are offered by the menu of the whole account and by the page of each Dinoz. The menu reads the
 * war once for all of them: each must still get exactly what its own page tells it.
 */
const HOUR = 3_600_000;
const inHours = (hours: number) => new Date(Date.now() + hours * HOUR);
const HOME = PlaceEnum.PORT_DE_PRECHE;
const RIVAL = PlaceEnum.FORCEBRUT;
const JUST_DECLARED = PlaceEnum.PLACE_DU_MARCHE;
const ACTIONS = ['castle_defend', 'castle_sdefend', 'castle_attack'];

const { clanWarEnabled } = gameConfig.world;
let server: FastifyInstance;

beforeAll(async () => {
	gameConfig.world.clanWarEnabled = true;
	server = await buildServer({ startBackgroundJobs: false });
	await server.ready();
});
beforeEach(async () => {
	await cleanDatabase();
	await prisma.secret.create({ data: { key: 'itinerant', value: String(PlaceEnum.NOWHERE) } });
});
afterAll(async () => {
	gameConfig.world.clanWarEnabled = clanWarEnabled;
	await server.close();
});

async function get<T>(cookie: string, url: string): Promise<T> {
	const response = await server.inject({ method: 'GET', url, headers: { cookie } });
	expect(response.statusCode, response.body).toBe(200);
	return response.json<T>();
}

async function createClan(name: string, seasonId: number, placeId: PlaceEnum) {
	const { id: leaderId } = await createTestUser({ withTutorial: false });
	const clan = await prisma.clan.create({ data: { name, leaderId, langs: [] } });
	await prisma.user.update({ where: { id: leaderId }, data: { clanId: clan.id } });
	await prisma.clanMember.create({ data: { clanId: clan.id, userId: leaderId, dateJoin: inHours(-900) } });
	const castle = await prisma.clanWarCastle.create({
		data: { seasonId, clanId: clan.id, placeId, life: 300, maxLife: 300, castleMana: 100, settledAt: new Date() }
	});
	return { id: clan.id, leaderId, castleId: castle.id };
}

it('offers the castles to each Dinoz of the account as its page does, reading the war once', async () => {
	// Third day of the season: the wars have begun.
	const season = await prisma.clanWarSeason.create({ data: { startAt: inHours(-60) } });
	const own = await createClan('Alpha', season.id, HOME);
	const rival = await createClan('Bravo', season.id, RIVAL);
	const next = await createClan('Charlie', season.id, JUST_DECLARED);
	await createClan('Delta', season.id, PlaceEnum.FOSSELAVE);
	const war = await prisma.clanWar.create({
		data: {
			seasonId: season.id,
			attackerClanId: rival.id,
			defenderClanId: own.id,
			startAt: inHours(-1),
			endAt: inHours(39)
		}
	});
	// Nobody may attack yet in this one: it was declared only 5 minutes ago.
	await prisma.clanWar.create({
		data: {
			seasonId: season.id,
			attackerClanId: own.id,
			defenderClanId: next.id,
			startAt: inHours(-5 / 60),
			endAt: inHours(39)
		}
	});
	const add = async (name: string, placeId: PlaceEnum, leaderId: number | null = null, life = 100) => {
		const { id } = await createTestDinoz({ userId: own.leaderId, name, placeId, canRename: false, life });
		await prisma.dinoz.update({ where: { id }, data: { order: id, leaderId } });
		return id;
	};
	const addOneInEachSituation = async () => {
		const guard = await add('On guard', HOME);
		await prisma.clanWarGuard.create({ data: { dinozId: guard, castleId: own.castleId, position: guard } });
		await add('At home', HOME);
		const raider = await add('Raider', RIVAL);
		await add('Its companion', RIVAL, raider);
		await add('Waiting to attack', JUST_DECLARED);
		await add('Before another castle', PlaceEnum.FOSSELAVE);
		await add('Lifeless', RIVAL, null, 0);
		await add('Far away', PlaceEnum.DINOVILLE);
	};
	const cookie = await createFixturePlayerSession(own.leaderId);
	const castlesIn = (actions: DinozFiche['actions']) =>
		actions.filter(({ name }) => ACTIONS.includes(name)).map(({ name, prop, label }) => [name, prop, label]);

	await addOneInEachSituation();
	const menu = await get<DinozFiche[]>(cookie, '/api/dinoz/menu');
	expect(Object.fromEntries(menu.map(({ name, actions }) => [name, castlesIn(actions)]))).toEqual({
		'On guard': [['castle_sdefend', undefined, undefined]],
		'At home': [['castle_defend', undefined, undefined]],
		Raider: [['castle_attack', rival.id, 'Bravo']],
		'Its companion': [],
		'Waiting to attack': [],
		'Before another castle': [],
		Lifeless: [],
		'Far away': []
	});
	for (const dinoz of menu) {
		const page = await get<DinozFiche>(cookie, `/api/dinoz/fiche/${dinoz.id}`);
		expect(page.actions, dinoz.name).toEqual(dinoz.actions);
	}
	// Seeing the castle of the rival tells the clan where it is, and the rival nothing.
	expect(await prisma.clanWar.findUnique({ where: { id: war.id } })).toMatchObject({
		attackerFound: false,
		defenderFound: true
	});

	const countQueries = async () => {
		const query = vi.spyOn(pg.Client.prototype, 'query');
		const { length } = await get<DinozFiche[]>(cookie, '/api/dinoz/menu');
		const queries = query.mock.calls.length;
		query.mockRestore();
		return { length, queries };
	};
	const some = await countQueries();
	await addOneInEachSituation();
	const twice = await countQueries();
	expect([some.length, twice.length]).toEqual([8, 16]);
	expect(twice.queries).toBe(some.queries);
});
