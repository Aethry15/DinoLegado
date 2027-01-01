import type { ActionFiche } from '@dinorpg/core/models/dinoz/dinozActions.js';
import type { DinozFiche } from '@dinorpg/core/models/dinoz/dinozFiche.js';
import { DinozStatusId } from '@dinorpg/core/models/dinoz/statusList.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Prisma } from '../../../prisma/index.js';
import gameConfig from '../../src/config/game.config.js';
import { findRestingDinoz, settleRest } from '../../src/Dinoz/Controller/getRestDinoz.controller.js';
import { prisma } from '../../src/prisma.js';
import { initialMonislScenarioState } from '../../src/Scenario/Service/monislScenarioState.service.js';
import buildServer from '../../src/server.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

/*
 * The menu draws every Dinoz of the account, each in its own situation. What they have in common is read once
 * and the rest for all of them together, so both sides are watched here: each Dinoz still gets exactly its own
 * actions, and more Dinoz do not mean more queries.
 */
const HOUR = 3_600_000;
const inHours = (hours: number) => new Date(Date.now() + hours * HOUR);

/** A thaw ends at midnight UTC. */
function midnightIn(days: number): Date {
	const midnight = inHours(days * 24);
	midnight.setUTCHours(0, 0, 0, 0);
	return midnight;
}

const activeFeatures = gameConfig.world.activeFeatures;
let server: FastifyInstance;

beforeAll(async () => {
	gameConfig.world.activeFeatures = [...new Set([...activeFeatures, 'monisl', 'cavmagnet'])];
	server = await buildServer({ startBackgroundJobs: false });
	await server.ready();
});

beforeEach(async () => {
	await cleanDatabase();
	await prisma.secret.create({ data: { key: 'itinerant', value: String(PlaceEnum.NOWHERE) } });
});

afterAll(async () => {
	gameConfig.world.activeFeatures = activeFeatures;
	await server.close();
});

async function get<T>(cookie: string, url: string): Promise<T> {
	const response = await server.inject({ method: 'GET', url, headers: { cookie } });
	expect(response.statusCode, response.body).toBe(200);
	return response.json<T>();
}

const getMenu = (cookie: string) => get<DinozFiche[]>(cookie, '/api/dinoz/menu');

/** The actions of each Dinoz in words, like 'npc monisl_pepper' or 'mission (Follower)', in the order of the menu. */
function actionsByName(menu: DinozFiche[]): Record<string, string[]> {
	const nameOf = (id: number) => menu.find(dinoz => dinoz.id === id)?.name;
	const describeAction = ({ name, prop, forDinoz }: ActionFiche) => {
		if (name === 'mission') return forDinoz ? `mission (${nameOf(forDinoz)})` : 'mission';
		if (name === 'dungeon') return `dungeon of ${nameOf(Number(prop))}`;
		return prop === undefined ? String(name) : `${name} ${prop}`;
	};
	return Object.fromEntries(menu.map(({ name, actions }) => [name, actions.map(describeAction)]));
}

async function addDinoz(userId: string, name: string, placeId: PlaceEnum, data: Prisma.DinozUncheckedUpdateInput = {}) {
	const { id } = await createTestDinoz({ userId, name, placeId, canRename: false, level: 20 });
	await prisma.dinoz.update({ where: { id }, data: { order: id, ...data } });
	return id;
}

const addMissions = (dinozId: number, missionKeys: string[], data: { progression: number; isCompleted?: boolean }) =>
	prisma.dinozMissions.createMany({ data: missionKeys.map(missionKey => ({ dinozId, missionKey, ...data })) });

/**
 * Gives the account what its Dinoz have in common. It returns how to add one Dinoz in each of the situations the
 * menu tells apart, named after it: once for an account with all of them, again for one with twice as many.
 */
async function createVariedAccount(userId: string) {
	const [rival, otherRival] = [await createTestUser(), await createTestUser()];
	const [gathering, portal, door] = [
		await prisma.dinozConcentrationSession.create({ data: { scopeKey: 'portal:gathering' } }),
		await prisma.dinozConcentrationSession.create({ data: { scopeKey: 'portal:open', state: 'OPEN' } }),
		await prisma.dinozConcentrationSession.create({ data: { scopeKey: 'caush:door', state: 'OPEN' } })
	];
	const battle = await prisma.clanBattle.create({
		data: {
			leftClanId: (await prisma.clan.create({ data: { name: 'Alpha', leaderId: rival.id, langs: [] } })).id,
			rightClanId: (await prisma.clan.create({ data: { name: 'Bravo', leaderId: otherRival.id, langs: [] } })).id,
			placeId: PlaceEnum.DINOVILLE,
			theme: 'test',
			obstacles: [],
			startAt: inHours(-1),
			endAt: inHours(9),
			lastCountAt: inHours(-1)
		}
	});
	const { id: championshipId } = await prisma.clanChampionship.create({
		data: { registrationAt: inHours(-9), registrationEndAt: inHours(-8), startAt: inHours(-7) }
	});
	await prisma.clanChampionshipMatch.create({ data: { championshipId, battleId: battle.id, round: 1, slot: 1 } });
	await prisma.devourerControl.create({ data: { placeId: PlaceEnum.DEVOREUSE_DU_NORD, userId: rival.id } });
	const tower = await prisma.devourerControl.create({ data: { placeId: PlaceEnum.DEVOREUSE_DE_L_EST, userId } });
	await prisma.bioshaEvent.create({ data: { startAt: inHours(-5), endAt: inHours(90), maxHp: 50_000, hp: 30_000 } });
	await prisma.userScenario.create({ data: { userId, scenarioKey: 'magnet', progression: 1 } });
	const account = { hotpanConsumedAt: inHours(-90).toISOString(), mgard1: true, mgard2: true };
	await prisma.userScenario.create({
		data: { userId, scenarioKey: 'monisl', progression: 0, state: { ...initialMonislScenarioState, account } }
	});
	const onIsland = { status: { create: { statusId: DinozStatusId.MONISL } } };
	// Only one of each: one Dinoz is treated at a time, and the offer of the port waits for the account's turn.
	const patient = await addDinoz(userId, 'At the clinic', PlaceEnum.CLINIQUE, { state: 'clinic' });
	await prisma.clinicTreatment.create({
		data: { userId, dinozId: patient, startedAt: inHours(-1), readyAt: inHours(1) }
	});
	await addDinoz(userId, 'At the port', PlaceEnum.PORT_MONSTRUEUX, onIsland);

	return async function addOneInEachSituation() {
		const add = (name: string, placeId: PlaceEnum, data?: Prisma.DinozUncheckedUpdateInput) =>
			addDinoz(userId, name, placeId, data);
		await add('Resting', PlaceEnum.DINOVILLE, { state: 'resting', stateTimer: inHours(-0.5), life: 10 });
		await add('Frozen', PlaceEnum.DINOVILLE, { state: 'frozen' });
		await add('Thawing', PlaceEnum.DINOVILLE, { state: 'unfreezing', stateTimer: midnightIn(2) });
		await add('On sale', PlaceEnum.DINOVILLE, { state: 'selling' });
		const miner = await add('Mining', PlaceEnum.MINES_DE_CORAIL, { state: 'mining' });
		await prisma.dinozMine.create({
			data: { dinozId: miner, zone: 'gtc', startedAt: inHours(-1), shiftEndsAt: inHours(7) }
		});
		const concentrating = await add('Concentrating', PlaceEnum.DINOVILLE);
		const atPortal = await add('At the portal', PlaceEnum.DINOVILLE);
		const atDoor = await add('At the door', PlaceEnum.DINOVILLE);
		await prisma.dinozConcentration.createMany({
			data: [
				{ dinozId: concentrating, sessionId: gathering.id },
				{ dinozId: atPortal, sessionId: portal.id },
				{ dinozId: atDoor, sessionId: door.id }
			]
		});
		const explorer = await add('Explorer', PlaceEnum.CIMETIERE);
		await add('Its companion', PlaceEnum.CIMETIERE, { leaderId: explorer });
		await prisma.mtDungeonRun.create({
			data: { userId, leaderDinozId: explorer, mapId: 'skull_0', x: 1, y: 1, l: 0 }
		});
		await add('At a dungeon', PlaceEnum.PYLONES_DE_MAGNETITES);
		const leader = await add('Leader', PlaceEnum.FOSSELAVE);
		const follower = await add('Follower', PlaceEnum.FOSSELAVE, { leaderId: leader });
		await addMissions(follower, ['elmafire'], { progression: 0 });
		await addMissions(await add('On a mission', PlaceEnum.FOSSELAVE), ['elmafire'], { progression: 0 });
		await addMissions(await add('Waiting', PlaceEnum.FORCEBRUT), ['mmex5'], { progression: 4 });
		await add('With a quest', PlaceEnum.CITADELLE_DU_ROI);
		const ranger = await add('With a chest', PlaceEnum.FORGES_DU_GTC);
		await addMissions(ranger, ['rodriz', 'rodlif'], { progression: 9, isCompleted: true });
		await add('Before Biosha', PlaceEnum.FORCEBRUT);
		await add('At a rival tower', PlaceEnum.DEVOREUSE_DU_NORD);
		await add('At a free tower', PlaceEnum.DEVOREUSE_DE_L_OUEST);
		await add('Defending', PlaceEnum.DEVOREUSE_DE_L_EST, { devourerDefendedId: tower.id });
		const champion = await add('In the championship', PlaceEnum.DINOVILLE);
		await prisma.clanBattleDinoz.create({
			data: {
				battleId: battle.id,
				dinozId: champion,
				side: 'left',
				x: champion,
				y: 0,
				moves: 1,
				movesSince: new Date()
			}
		});
		await add('Lifeless', PlaceEnum.DINOVILLE, { life: 0 });
		await add('On the island', PlaceEnum.AVANT_POSTE_VEGETOX, onIsland);
	};
}

describe('Dinoz menu of a whole account', () => {
	it('gives each Dinoz the actions of its own situation, the same as its page', async () => {
		const { id: userId } = await createTestUser({ withTutorial: false });
		const addOneInEachSituation = await createVariedAccount(userId);
		await addOneInEachSituation();
		const cookie = await createFixturePlayerSession(userId);

		const menu = await getMenu(cookie);

		const expected = {
			'At the clinic': [],
			'At the port': ['fight', 'npc monisl_frutguard', 'npc monisl_vegeguard', 'npc monisl_mbegin_offer'],
			Resting: ['stop_rest'],
			// There is no room for another active Dinoz.
			Frozen: [],
			Thawing: ['congel'],
			'On sale': ['market'],
			Mining: ['mine'],
			Concentrating: ['stop_concen'],
			'At the portal': ['enter_portal'],
			'At the door': ['enter_door'],
			Explorer: ['dungeon of Explorer'],
			'Its companion': ['dungeon of Explorer'],
			'At a dungeon': ['fight', 'shop 7', 'dungeon_enter'],
			Leader: ['disband', 'fight', 'npc shaman_mou', 'mission (Follower)'],
			Follower: ['unfollow', 'change_leader', 'npc shaman_mou', 'mission'],
			'On a mission': ['follow', 'fight', 'npc shaman_mou', 'mission'],
			Waiting: [],
			'With a quest': ['fight', 'npc rocky_king_magnet1'],
			'With a chest': ['fight', 'npc_mission_chest rodeur', 'shop 2', 'npc strange_ranger_reward'],
			'Before Biosha': ['follow', 'fight', 'biosha', 'npc strange_rocky', 'npc maitrZenit', 'npc forcebrut_organizer'],
			'At a rival tower': ['fight', 'tower_attack'],
			'At a free tower': ['fight', 'tower_defend'],
			Defending: ['defending_devourer', 'stop_defend_tower'],
			'In the championship': [],
			Lifeless: ['resurrect'],
			'On the island': ['fight', 'npc monisl_pepper']
		};
		const actions = actionsByName(menu);
		expect(actions).toEqual(expected);
		expect(Object.keys(actions)).toEqual(Object.keys(expected));
		expect(Object.fromEntries(menu.filter(({ state }) => state).map(({ name, state }) => [name, state]))).toEqual({
			'At the clinic': 'clinic',
			Resting: 'resting',
			Frozen: 'frozen',
			Thawing: 'unfreezing',
			'On sale': 'selling',
			Mining: 'mining'
		});
		// The page reads for its Dinoz alone what the menu reads for all of them at once.
		for (const dinoz of menu) {
			const page = await get<DinozFiche>(cookie, `/api/dinoz/fiche/${dinoz.id}`);
			expect(page.actions, dinoz.name).toEqual(dinoz.actions);
		}
	});

	it('asks the database the same for twice as many Dinoz', async () => {
		const { id: userId } = await createTestUser({ withTutorial: false });
		const addOneInEachSituation = await createVariedAccount(userId);
		const cookie = await createFixturePlayerSession(userId);
		const countQueries = async () => {
			await getMenu(cookie);
			const query = vi.spyOn(pg.Client.prototype, 'query');
			const menu = await getMenu(cookie);
			const queries = query.mock.calls.length;
			query.mockRestore();
			return { dinoz: menu.length, queries };
		};

		await addOneInEachSituation();
		const some = await countQueries();
		await addOneInEachSituation();
		const twice = await countQueries();

		expect([some.dinoz, twice.dinoz]).toEqual([26, 50]);
		expect(twice.queries).toBe(some.queries);
		// With every situation at once it asks 66 times: there is room for a few more, not for one per Dinoz.
		expect(some.queries).toBeLessThanOrEqual(75);
	});

	it('settles in one visit what time has done to all of them', async () => {
		const { id: userId } = await createTestUser({ withTutorial: false });
		await addDinoz(userId, 'Rested', PlaceEnum.DINOVILLE, {
			state: 'resting',
			stateTimer: inHours(-2.5),
			life: 10
		});
		await addDinoz(userId, 'Thawed', PlaceEnum.DEVOREUSE_DU_NORD, { state: 'unfreezing', stateTimer: midnightIn(0) });
		const cured = await addDinoz(userId, 'Cured', PlaceEnum.DEVOREUSE_DE_L_EST, { state: 'clinic', life: 40 });
		const operated = await addDinoz(userId, 'Operated', PlaceEnum.DEVOREUSE_DE_L_OUEST, { state: 'clinic' });
		const treatment = { userId, startedAt: inHours(-3), readyAt: inHours(-2) };
		await prisma.clinicTreatment.create({ data: { ...treatment, dinozId: cured } });
		await prisma.dinozSurgery.create({
			data: { ...treatment, dinozId: operated, oldDisplay: 'A00000000000000', newDisplay: 'A10000000000000' }
		});
		const miner = await addDinoz(userId, 'Miner', PlaceEnum.MINES_DE_CORAIL, { state: 'mining' });
		const shift = { zone: 'gtc', startedAt: inHours(-9), shiftEndsAt: inHours(-1) };
		await prisma.dinozMine.create({ data: { ...shift, dinozId: miner } });
		const cookie = await createFixturePlayerSession(userId);

		const menu = await getMenu(cookie);

		expect(menu.map(({ name, state, life }) => [name, state, life])).toEqual([
			['Rested', 'resting', 12],
			['Thawed', null, 100],
			['Cured', null, 100],
			['Operated', null, 100],
			['Miner', 'mining', 100]
		]);
		expect(actionsByName(menu)).toEqual({
			Rested: ['stop_rest'],
			Thawed: ['fight', 'tower_defend'],
			Cured: ['fight', 'tower_defend'],
			Operated: ['fight', 'tower_defend'],
			Miner: ['mine']
		});
		expect(menu[0].rest).toMatchObject({ regen: 1, maxed: false });
		expect(menu.find(({ name }) => name === 'Operated')?.display).toBe('A10000000000000');
		expect(await prisma.dinozMine.findUnique({ where: { dinozId: miner } })).toMatchObject({ shifts: 1 });
	});

	it('does not undo what the player does while it settles the others', async () => {
		const { id: userId } = await createTestUser({ withTutorial: false });
		const rest = { state: 'resting', stateTimer: inHours(-2.5), life: 10 } as const;
		const sleeper = await addDinoz(userId, 'Sleeper', PlaceEnum.DINOVILLE, rest);
		const woken = await addDinoz(userId, 'Woken', PlaceEnum.DINOVILLE, rest);
		const resting = await findRestingDinoz(prisma, userId, [sleeper, woken]);

		const awake = { state: null, stateTimer: null, life: 50 };
		await prisma.dinoz.update({ where: { id: woken }, data: awake });
		for (const dinoz of resting.values()) await settleRest(prisma, dinoz);

		expect(await prisma.dinoz.findUnique({ where: { id: woken } })).toMatchObject(awake);
		expect(await prisma.dinoz.findUnique({ where: { id: sleeper } })).toMatchObject({ state: 'resting', life: 12 });
	});

	it('answers two players who ask at once with what is theirs alone', async () => {
		const players = [await createTestUser({ withTutorial: false }), await createTestUser({ withTutorial: false })];
		const rival = await createTestUser();
		await prisma.devourerControl.create({ data: { placeId: PlaceEnum.DEVOREUSE_DU_NORD, userId: rival.id } });
		const rangers: number[] = [];
		for (const { id: userId } of players) {
			await addDinoz(userId, 'With a quest', PlaceEnum.CITADELLE_DU_ROI);
			await addDinoz(userId, 'At a rival tower', PlaceEnum.DEVOREUSE_DU_NORD);
			await addDinoz(userId, 'Frozen', PlaceEnum.DINOVILLE, { state: 'frozen' });
			rangers.push(await addDinoz(userId, 'At the forges', PlaceEnum.FORGES_DU_GTC));
		}
		// The first is ahead in a quest and has no attacks left; the second has a chest to claim.
		await prisma.userScenario.create({ data: { userId: players[0].id, scenarioKey: 'magnet', progression: 1 } });
		await prisma.user.update({ where: { id: players[0].id }, data: { devourerAttacksLeft: 0 } });
		await addMissions(rangers[1], ['rodriz', 'rodlif'], { progression: 9, isCompleted: true });
		const cookies = [await createFixturePlayerSession(players[0].id), await createFixturePlayerSession(players[1].id)];

		const alone = [await getMenu(cookies[0]), await getMenu(cookies[1])];
		const turns = [0, 1, 0, 1, 1, 0];
		const atOnce = await Promise.all(turns.map(player => getMenu(cookies[player])));

		expect(atOnce).toEqual(turns.map(player => alone[player]));
		expect(alone.map(actionsByName)).toEqual([
			{
				'With a quest': ['fight', 'npc rocky_king_magnet1'],
				'At a rival tower': ['fight'],
				Frozen: ['stop_congel'],
				'At the forges': ['fight', 'shop 2', 'npc strange_ranger_intro']
			},
			{
				'With a quest': ['fight', 'npc sGarde_magnet0'],
				'At a rival tower': ['fight', 'tower_attack'],
				Frozen: ['stop_congel'],
				'At the forges': ['fight', 'npc_mission_chest rodeur', 'shop 2', 'npc strange_ranger_reward']
			}
		]);
	});

	it('sees in the next visit what has just changed', async () => {
		const { id: userId } = await createTestUser({ withTutorial: false });
		await addDinoz(userId, 'With a quest', PlaceEnum.CITADELLE_DU_ROI);
		const ranger = await addDinoz(userId, 'With a chest', PlaceEnum.FORGES_DU_GTC);
		await addMissions(ranger, ['rodriz', 'rodlif'], { progression: 9, isCompleted: true });
		const atTower = await addDinoz(userId, 'At a free tower', PlaceEnum.DEVOREUSE_DU_NORD);
		const cookie = await createFixturePlayerSession(userId);

		expect(actionsByName(await getMenu(cookie))).toEqual({
			'With a quest': ['fight', 'npc sGarde_magnet0'],
			'With a chest': ['fight', 'npc_mission_chest rodeur', 'shop 2', 'npc strange_ranger_reward'],
			'At a free tower': ['fight', 'tower_defend']
		});

		await prisma.userScenario.create({ data: { userId, scenarioKey: 'magnet', progression: 1 } });
		await prisma.userNpcMissionReward.create({ data: { userId, group: 'rodeur' } });
		await prisma.dinozConcentrationSession.create({
			data: { scopeKey: 'portal:test', participants: { create: { dinozId: atTower } } }
		});

		expect(actionsByName(await getMenu(cookie))).toEqual({
			'With a quest': ['fight', 'npc rocky_king_magnet1'],
			'With a chest': ['fight', 'shop 2', 'npc strange_ranger_reward'],
			'At a free tower': ['stop_concen']
		});
	});
});
