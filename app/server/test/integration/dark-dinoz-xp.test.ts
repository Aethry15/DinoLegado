/**
 * The Dark Dinoz of levels 62 to 68: who meets them (an account that has completed the missions of the
 * Captain of the Guard once, with a Dinoz of level 55), and the XP they give with the general multiplier (x4)
 * and the one of the zone (x2 in the west of Dinotown and in the islands, and also in the rest of Dinoland,
 * where the other monsters stay at x1).
 */
import { randomUUID } from 'node:crypto';

import { DinozStatusId } from '@dinorpg/core/models/dinoz/statusList.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { FighterType } from '@dinorpg/core/models/fight/fighterType.js';
import { FightOutcome, type FightResult } from '@dinorpg/core/models/fight/fightResult.js';
import { Item } from '@dinorpg/core/models/items/itemList.js';
import { NPC_MISSION_LISTS } from '@dinorpg/core/models/missions/npcMissionRewards.js';
import type { MonsterKey } from '@dinorpg/core/models/monster/monsterKey.js';
import { monsterByKey } from '@dinorpg/core/models/monster/monsterKeyMap.js';
import { monsterList } from '@dinorpg/core/models/monster/monsterList.js';
import { monsterLivesAt } from '@dinorpg/core/models/monster/monsterSpawn.js';
import { placeListv2 } from '@dinorpg/core/models/place/placeListv2.js';
import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
	calculateFightVsMonsters,
	generateMonsterList,
	rewardFightVsMonsters
} from '../../src/Fight/Service/fight.service.js';
import * as gameEvents from '../../src/GameEvent/Service/gameEvent.service.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

const DARK = ['darkic', 'darkid', 'darkie', 'darkif', 'darkig', 'darkih'];
const CAPTAIN = 'roi';
const CAPTAIN_MISSIONS = NPC_MISSION_LISTS.get(CAPTAIN)!.missionKeys;
let server: FastifyInstance;
/** An account that has completed the Captain's missions. */
let account: string;

beforeAll(async () => {
	server = await buildServer({ startBackgroundJobs: false });
	await server.ready();
});
afterAll(async () => server.close());
beforeEach(async () => {
	await cleanDatabase();
	account = (await createTestUser({ withTutorial: false })).id;
	await completedCaptainMissions(account);
	vi.spyOn(gameEvents, 'getActiveGameEvents').mockReturnValue([]);
});
afterEach(() => vi.restoreAllMocks());

/** The account received the reward of the Captain's list, which stays when the Dinoz reincarnates. */
const completedCaptainMissions = (userId: string) =>
	prisma.userNpcMissionReward.create({ data: { userId, group: CAPTAIN } });

/** The first Dinoz leads the others. They are strong enough to win every fight. */
async function group(placeId: PlaceEnum, levels: number[]) {
	const user = await createTestUser({ withTutorial: false });
	await completedCaptainMissions(user.id);
	const ids: number[] = [];
	for (const level of levels) {
		const dinoz = await createTestDinoz({
			userId: user.id,
			placeId,
			level,
			name: `Dark ${ids.length + 1}`,
			canRename: false,
			remaining: 0,
			life: 100_000,
			maxLife: 100_000,
			nbrUpFire: 1000,
			nbrUpWood: 1000,
			nbrUpWater: 1000,
			nbrUpLightning: 1000,
			nbrUpAir: 1000
		});
		ids.push(dinoz.id);
	}
	await prisma.dinoz.updateMany({ where: { id: { in: ids.slice(1) } }, data: { leaderId: ids[0] } });
	return { userId: user.id, ids, cookie: await createFixturePlayerSession(user.id) };
}

async function experience(ids: number[]) {
	const rows = await prisma.dinoz.findMany({ where: { id: { in: ids } }, orderBy: { id: 'asc' } });
	return rows.map(row => row.experience);
}

async function winAgainst(
	keys: MonsterKey[],
	placeId: PlaceEnum,
	levels: number[],
	items: Item[] = [],
	mapProgression = false
) {
	const { userId, ids } = await group(placeId, levels);
	await prisma.dinozItems.createMany({ data: items.map(itemId => ({ dinozId: ids[0], itemId })) });
	const user = await prisma.user.findUniqueOrThrow({
		where: { id: userId },
		select: { id: true, clanId: true, teacher: true, cooker: true, items: true }
	});
	const team = await prisma.dinoz.findMany({
		where: { id: { in: ids } },
		orderBy: { id: 'asc' },
		include: { status: true, skills: true, items: true, catches: true }
	});
	const monsters = keys.map(key => monsterByKey[key]!);
	const fight = calculateFightVsMonsters(team, user, placeId, monsters, `dark-${keys.join('-')}`);
	expect(fight.outcome).toBe(FightOutcome.AttackerWin);
	await rewardFightVsMonsters(team, monsters, fight, placeId, user, { disableMonsterHuntReward: true, mapProgression });
	return experience(ids);
}

/** 200 encounters of a group, always the same ones. */
async function encounters(placeId: PlaceEnum, ...levels: number[]) {
	const team = levels.map((level, index) => ({ id: index + 1, level, placeId, userId: account }));
	let seed = 12345;
	const random = vi.spyOn(Math, 'random').mockImplementation(() => {
		seed = (seed * 1103515245 + 12345) % 2147483648;
		return seed / 2147483648;
	});
	const lists: string[][] = [];
	for (let i = 0; i < 200; i++) lists.push((await generateMonsterList(team, placeId)).map(monster => monster.name));
	random.mockRestore();
	return lists;
}

async function met(placeId: PlaceEnum, ...levels: number[]) {
	const seen = new Set((await encounters(placeId, ...levels)).flat());
	return DARK.filter(key => seen.has(key));
}

const darkIn = (list: string[]) => list.filter(name => DARK.includes(name)).length;

/** Independent expectation for the level 65 map fights below, including mixed encounters. */
function expectedXp(fight: FightResult, placeId: PlaceEnum, level: number, teamLevel: number, zone: number) {
	const place = Object.values(placeListv2).find(p => p.placeId === placeId)!;
	const wild = Object.values(monsterList).filter(monster => monsterLivesAt(monster, place));
	const monsters = fight.fighters.filter(f => f.type === FighterType.MONSTER);
	expect(monsters.length).toBeGreaterThan(0);
	const base = monsters.reduce((sum, { name }) => {
		const monster = wild.find(candidate => candidate.name === name)!;
		const bonus = Math.abs(monster.level - level) <= 5 ? (monster.xpBonus ?? 0) : 0;
		const factor = monster.level >= level ? 1 : 8 / (8 + level - monster.level);
		const own = DARK.includes(name) ? Math.max(1, 2 / zone) : 1;
		return sum + ((monster.xp ?? 10) * factor * (level / teamLevel) + bonus) * own;
	}, 0);
	const raw = Math.round(base * 1.6 * 4) * zone * 1.35;
	return Math.round(monsters.some(m => DARK.includes(m.name)) && raw > 240 ? 400 - 12800 / (raw - 160) : raw);
}

describe('Who meets the Dark Dinoz', () => {
	it.each([
		PlaceEnum.FORCEBRUT,
		PlaceEnum.COLLINES_ESCARPEES,
		PlaceEnum.FOUTAINE_DE_JOUVENCE,
		PlaceEnum.DINOVILLE,
		PlaceEnum.PORT_DE_PRECHE,
		PlaceEnum.DINOPLAZA,
		PlaceEnum.VILLA,
		PlaceEnum.CHUTES_MUTANTES,
		PlaceEnum.DOME_SOULAFLOTTE
	])('starts at level 55 at place %i', async placeId => {
		expect(await met(placeId, 54)).toEqual([]);
		expect(await met(placeId, 55)).toEqual(DARK);
	});

	it('has no upper level', async () => {
		expect(await met(PlaceEnum.FORCEBRUT, 80)).toEqual(DARK);
	});

	it('needs only one Dinoz of the level in the group, the leader or a follower', async () => {
		expect(await met(PlaceEnum.FORCEBRUT, 54, 54, 54)).toEqual([]);
		expect(await met(PlaceEnum.FORCEBRUT, 55, 20, 5)).toEqual(DARK);
		expect(await met(PlaceEnum.FORCEBRUT, 5, 20, 55)).toEqual(DARK);
	});

	it.each([PlaceEnum.FORCEBRUT, PlaceEnum.VILLA, PlaceEnum.CHUTES_MUTANTES])(
		'mixes them at random with the others at place %i',
		async placeId => {
			for (const level of [55, 60, 70]) {
				const lists = await encounters(placeId, level);
				const share = lists.filter(list => darkIn(list) > 0).length / lists.length;
				expect(share).toBeGreaterThan(0.4);
				expect(share).toBeLessThan(0.6);
				for (const list of lists) expect(list.length).toBeGreaterThan(0);
			}
		}
	);

	it('brings at most one for each Dinoz of the level', async () => {
		expect(Math.max(...(await encounters(PlaceEnum.FORCEBRUT, 60, 20, 20)).map(darkIn))).toBe(1);
		expect(Math.max(...(await encounters(PlaceEnum.FORCEBRUT, 60, 60, 20)).map(darkIn))).toBe(2);
	});

	it.each([PlaceEnum.GOUFFRE, PlaceEnum.CCRANE, PlaceEnum.CEXTRA])(
		'are not at place %i, in the Dark World or Caushemesh',
		async placeId => {
			expect(await met(placeId, 65)).toEqual([]);
		}
	);
});

describe('The missions of the Captain of the Guard', () => {
	/** A new account, whose Dinoz have completed these missions. Its one-time reward is not given yet. */
	async function newAccount(...missionsByDinoz: string[][]) {
		account = (await createTestUser({ withTutorial: false })).id;
		for (const [index, missions] of missionsByDinoz.entries()) {
			const { id } = await createTestDinoz({
				userId: account,
				placeId: PlaceEnum.FORCEBRUT,
				level: 20,
				name: `Guard ${index}`,
				canRename: false
			});
			await prisma.dinozMissions.createMany({
				data: missions.map(missionKey => ({ dinozId: id, missionKey, isCompleted: true }))
			});
		}
	}

	it('are the six of her list', () => {
		expect(CAPTAIN_MISSIONS).toEqual(['roia', 'roib', 'roic', 'roid', 'roie', 'roif']);
	});

	it('are needed by the account, whatever the level', async () => {
		await newAccount();
		expect(await met(PlaceEnum.FORCEBRUT, 65)).toEqual([]);
		expect(await met(PlaceEnum.VILLA, 80, 80)).toEqual([]);
	});

	it('must all be done, and by the same Dinoz', async () => {
		await newAccount(CAPTAIN_MISSIONS.slice(0, 5));
		expect(await met(PlaceEnum.FORCEBRUT, 65)).toEqual([]);
		await newAccount(CAPTAIN_MISSIONS.slice(0, 3), CAPTAIN_MISSIONS.slice(3));
		expect(await met(PlaceEnum.FORCEBRUT, 65)).toEqual([]);
	});

	it('count for the whole account once a Dinoz has done them, even with the reward still in the chest', async () => {
		await newAccount([], CAPTAIN_MISSIONS);
		expect(await met(PlaceEnum.FORCEBRUT, 65)).toEqual(DARK);
	});

	it('still count when the Dinoz that did them has reincarnated', async () => {
		await newAccount(CAPTAIN_MISSIONS);
		await completedCaptainMissions(account);
		await prisma.dinozMissions.deleteMany({ where: { dinoz: { userId: account } } });
		expect(await met(PlaceEnum.FORCEBRUT, 65)).toEqual(DARK);
	});

	it.each([
		['a fight asked by the player', true, 'fight'],
		['a move', true, 'move'],
		['a fight asked by the player', false, 'fight'],
		['a move', false, 'move']
	] as const)('decide in %s: %s', async (_name, done, kind) => {
		const { userId, ids, cookie } = await group(kind === 'fight' ? PlaceEnum.DINOVILLE : PlaceEnum.DINOPLAZA, [65]);
		if (!done) await prisma.userNpcMissionReward.deleteMany({ where: { userId } });
		// Always below the chance: the Dark Dinoz comes whenever the account can meet it.
		vi.spyOn(Math, 'random').mockReturnValue(0.1);
		const response = await server.inject({
			method: 'PUT',
			url: kind === 'fight' ? `/api/fight/${ids[0]}` : '/api/dinoz/move',
			headers: { cookie },
			payload:
				kind === 'fight'
					? { dinozId: ids[0], operationId: randomUUID(), autoReequip: false }
					: { dinozId: ids[0], placeId: PlaceEnum.GO_TO_DINOVILLE }
		});
		expect(response.statusCode).toBe(200);
		const monsters = response.json<FightResult>().fighters.filter(f => f.type === FighterType.MONSTER);
		expect(monsters.length).toBeGreaterThan(0);
		expect(darkIn(monsters.map(({ name }) => name))).toBe(done ? 1 : 0);
	});
});

describe('XP of the Dark Dinoz', () => {
	it('awards the base to each member of a trio and applies Encyclopedia afterwards', async () => {
		const levels = [65, 65, 65];
		const place = PlaceEnum.DINOVILLE;
		expect(await winAgainst(['darkih', 'darkih'], place, levels, [], true)).toEqual([383, 383, 383]);
		expect(await winAgainst(['darkih', 'darkih', 'darkih'], place, levels, [Item.ENCYCLOPEDIA], true)).toEqual([
			Math.round(390 * 1.15),
			390,
			390
		]);
	});

	// Scripted encounters remain on the original formula outside the map progression path.
	it.each([
		// 55 x 1.6 x 4 = 352, and x2 in all of Dinoland.
		['darkic', PlaceEnum.FORCEBRUT, [62], [704]],
		// One less than in the west for each, because here the x2 goes before the rounding.
		['darkih', PlaceEnum.DINOVILLE, [65, 20], [783, 271]],
		// The other monsters of Dinoland stay at x1: 10 x 4/61 x 1.6 x 4.
		['wolf', PlaceEnum.FORCEBRUT, [62], [4]],
		['darkic', PlaceEnum.VILLA, [62], [704]],
		// 60 x 4/6 (two levels above) x 1.6 x 4 = 256, and x2.
		['darkid', PlaceEnum.VILLA, [65], [512]],
		['darkie', PlaceEnum.POSTE_DE_GARDE, [64], [832]],
		['darkif', PlaceEnum.VILLA, [65], [896]],
		['darkih', PlaceEnum.POSTE_DE_GARDE, [68], [1024]],
		// The islands give x2 too, from the first level that meets them.
		['darkic', PlaceEnum.CHUTES_MUTANTES, [55], [704]],
		// A group shares it by level: 65/130 for each one.
		['darkih', PlaceEnum.CHATEAU_DE_DINOVILLE, [65, 65], [512, 512]],
		// A follower far below the level gets its share too: 80 x 65/85 x 1.6 and 80 x 20/85 x 1.8.
		['darkih', PlaceEnum.CHATEAU_DE_DINOVILLE, [65, 20], [784, 272]],
		// 75 x 62/195, 75 x 65/195 and 75 x 4/6 x 68/195.
		['darkig', PlaceEnum.VILLA, [62, 65, 68], [306, 320, 224]]
	] as [MonsterKey, PlaceEnum, number[], number[]][])(
		'%s at place %i for levels %j gives %j',
		async (key, placeId, levels, xp) => {
			expect(await winAgainst([key], placeId, levels)).toEqual(xp);
		}
	);

	it('doubles only the Dark Dinoz of a mixed fight in Dinoland', async () => {
		// (55 x 2 + 10 x 4/61) x 1.6 x 4 = 708. With the wolf doubled too it would be 712.
		expect(await winAgainst(['darkic', 'wolf'], PlaceEnum.FORCEBRUT, [62])).toEqual([708]);
	});

	it('adds the bonus of the Encyclopedia before the zone', async () => {
		// 352 x 1.15 = 405, and x2.
		expect(await winAgainst(['darkic'], PlaceEnum.VILLA, [62], [Item.ENCYCLOPEDIA])).toEqual([810]);
	});

	it('gives the zone multiplier in a fight asked by the player, alone and in a group', async () => {
		for (const [placeId, zone, levels] of [
			[PlaceEnum.VILLA, 2, [65]],
			[PlaceEnum.VILLA, 2, [65, 65]],
			[PlaceEnum.FORCEBRUT, 1, [65]],
			[PlaceEnum.FORCEBRUT, 1, [65, 65]]
		] as [PlaceEnum, number, number[]][]) {
			const { ids, cookie } = await group(placeId, levels);
			const response = await server.inject({
				method: 'PUT',
				url: `/api/fight/${ids[0]}`,
				headers: { cookie },
				payload: { dinozId: ids[0], operationId: randomUUID(), autoReequip: false }
			});
			expect(response.statusCode).toBe(200);
			const fight = response.json<FightResult>();
			expect(fight.result).toBe(true);
			const xp = expectedXp(fight, placeId, 65, 65 * levels.length, zone);
			expect(await experience(ids)).toEqual(levels.map(() => xp));
		}
	});

	it.each([
		[
			'the Jungle (x4) to the Mutant Falls (x2)',
			PlaceEnum.AUREE_DE_LA_FORET,
			PlaceEnum.GO_TO_CHUTES,
			PlaceEnum.CHUTES_MUTANTES,
			2
		],
		['Dinoplaza (x2) to Dinotown (x1)', PlaceEnum.DINOPLAZA, PlaceEnum.GO_TO_DINOVILLE, PlaceEnum.DINOVILLE, 1],
		[
			'Dinoland (x1) to the Great Volcano (x2)',
			PlaceEnum.COLLINES_ESCARPEES,
			PlaceEnum.GO_TO_GRAND_TOUT_CHAUD,
			PlaceEnum.PENTES_DE_BASALTE,
			2
		]
	])('uses the zone of the fight, not the one it leaves, on the move from %s', async (_name, from, door, to, zone) => {
		const { ids, cookie } = await group(from, [65]);
		await prisma.dinozStatus.create({ data: { dinozId: ids[0], statusId: DinozStatusId.CLIMBING_GEAR } });
		const response = await server.inject({
			method: 'PUT',
			url: '/api/dinoz/move',
			headers: { cookie },
			payload: { dinozId: ids[0], placeId: door }
		});
		expect(response.statusCode).toBe(200);
		const fight = response.json<FightResult>();
		expect(fight.result).toBe(true);
		expect(await experience(ids)).toEqual([expectedXp(fight, to, 65, 65, zone)]);
	});
});
