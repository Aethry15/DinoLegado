import { randomUUID } from 'node:crypto';

import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { RaceEnum } from '@dinorpg/core/models/enums/Race.js';
import { Item } from '@dinorpg/core/models/items/itemList.js';
import { Reward } from '@dinorpg/core/models/rewards/rewardList.js';
import type { DemonShopInventory, DemonShopRecovery } from '@dinorpg/core/models/shop/demonShop.js';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import gameConfig from '../../src/config/game.config.js';
import { ensureJobsExist } from '../../src/jobs/ensureJobs.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { DEMON_CEMETERY_JOB_KEY, purgeDemonCemetery } from '../../src/Shop/Service/demonCemetery.service.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const PRICE = 14;

let server: FastifyInstance;
const activeFeatures = [...gameConfig.world.activeFeatures];

beforeAll(async () => {
	gameConfig.world.activeFeatures = [...new Set([...activeFeatures, 'katatombs', 'demonShop'])];
	server = await buildServer({ startBackgroundJobs: false });
	await server.ready();
});

beforeEach(async () => {
	await cleanDatabase();
	await prisma.secret.create({ data: { key: 'itinerant', value: String(PlaceEnum.NOWHERE) } });
	const profile = {
		enabled: true,
		price: 700,
		fire: 1,
		wood: 8,
		water: 1,
		lightning: 1,
		air: 0,
		racialSkillIds: [61111],
		skillRolls: []
	};
	await prisma.demonShopProfile.upsert({
		where: { raceId: RaceEnum.GORILLOZ_DEMON },
		update: profile,
		create: { raceId: RaceEnum.GORILLOZ_DEMON, ...profile }
	});
});

afterAll(async () => {
	gameConfig.world.activeFeatures = activeFeatures;
	await server.close();
});

async function newPlayer() {
	const user = await createTestUser();
	await prisma.ranking.update({ where: { userId: user.id }, data: { points: 10, dinozCount: 1, average: 10 } });
	await prisma.userRewards.create({ data: { userId: user.id, rewardId: Reward.DEMON } });
	await prisma.userItems.create({ data: { userId: user.id, itemId: Item.DEMON_TICKET, quantity: 0 } });
	const dinoz = await createTestDinoz({ userId: user.id, level: 10, placeId: PlaceEnum.CIMETIERE });
	const cookie = await createFixturePlayerSession(user.id);
	const url = '/api/shop/demon/' + dinoz.id;
	const act = (action: 'sacrifice' | 'recover', version: number) =>
		server.inject({
			method: 'POST',
			url: url + '/' + action,
			headers: { cookie },
			payload: { version, price: PRICE }
		});
	return {
		user,
		dinoz,
		act,
		shop: async () => (await server.inject({ method: 'GET', url, headers: { cookie } })).json<DemonShopInventory>(),
		list: async () =>
			(
				await server.inject({ method: 'GET', url: '/api/shop/demon/sacrificed', headers: { cookie } })
			).json<DemonShopRecovery>(),
		tickets: async () =>
			(
				await prisma.userItems.findUniqueOrThrow({
					where: { itemId_userId: { itemId: Item.DEMON_TICKET, userId: user.id } }
				})
			).quantity
	};
}

/** As if the last sacrifice or recovery of the Dinoz had been made that long ago. */
const age = (dinozId: number, ms: number) =>
	prisma.demonShopSacrifice.update({ where: { dinozId }, data: { changedAt: new Date(Date.now() - ms) } });
const alive = async (dinozId: number) => (await prisma.dinoz.count({ where: { id: dinozId } })) === 1;

/** Every row of every table, as text. */
async function readDatabase(): Promise<Map<string, string[]>> {
	const tables = await prisma.$queryRaw<{ name: string }[]>`
		SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
		WHERE n.nspname = 'public' AND c.relkind = 'r' ORDER BY 1
	`;
	const content = new Map<string, string[]>();
	for (const { name } of tables) {
		const rows = await prisma.$queryRawUnsafe<{ row: string }[]>(
			`SELECT to_jsonb(t)::text AS row FROM "${name}" t ORDER BY 1`
		);
		content.set(
			name,
			rows.map(({ row }) => row)
		);
	}
	return content;
}

async function newBattle(clanIds: [number, number], finishedAt: Date | null) {
	return prisma.clanBattle.create({
		data: {
			leftClanId: clanIds[0],
			rightClanId: clanIds[1],
			placeId: PlaceEnum.DINOVILLE,
			theme: 'forest',
			obstacles: [],
			startAt: new Date(Date.now() - 3 * DAY),
			endAt: new Date(Date.now() - DAY),
			lastCountAt: new Date(Date.now() - DAY),
			finishedAt
		}
	});
}

async function newClans(): Promise<[number, number]> {
	const ids: number[] = [];
	for (let index = 0; index < 2; index++) {
		const leader = await createTestUser();
		ids.push((await prisma.clan.create({ data: { name: 'Clan' + randomUUID(), leaderId: leader.id } })).id);
	}
	return [ids[0], ids[1]];
}

/** Gives the Dinoz one row in each table that keeps something of a Dinoz. */
async function fillDinoz(userId: string, dinozId: number, clanIds: [number, number]) {
	const date = new Date(Date.now() - 40 * DAY);
	const battle = await newBattle(clanIds, date);
	const session = await prisma.dinozConcentrationSession.create({ data: { scopeKey: 'prueba' + dinozId } });
	const dojo = await prisma.dojo.upsert({ where: { userId }, update: {}, create: { userId } });
	await prisma.dinozCatch.create({ data: { dinozId, hp: 5, monsterId: 'goupi' } });
	await prisma.dinozItems.create({ data: { dinozId, itemId: Item.POTION_IRMA } });
	await prisma.dinozSkills.create({ data: { dinozId, skillId: 11101 } });
	await prisma.dinozSkillsUnlockable.create({ data: { dinozId, skillId: 11102 } });
	await prisma.dinozStatus.create({ data: { dinozId, statusId: 3 } });
	await prisma.dinozMissions.create({ data: { dinozId, missionKey: 'prueba' } });
	await prisma.dinozConcentration.create({ data: { dinozId, sessionId: session.id } });
	await prisma.dinozMine.create({ data: { dinozId, zone: 'z', startedAt: date, shiftEndsAt: date } });
	await prisma.dinozSurgery.create({
		data: { dinozId, userId, startedAt: date, readyAt: date, oldDisplay: 'a', newDisplay: 'b' }
	});
	await prisma.clinicTreatment.upsert({
		where: { userId },
		update: {},
		create: { userId, dinozId, startedAt: date, readyAt: date, finishedAt: date }
	});
	await prisma.report.create({ data: { reporterId: userId, reportedDinozId: dinozId, reason: 'nombre' } });
	await prisma.dojoTeam.create({ data: { dojoId: dojo.id, dinozId, fighted: true } });
	await prisma.dojoOpponents.create({ data: { dojoId: dojo.id, dinozId, fighted: true } });
	await prisma.dojoChallengeHistory.create({
		data: { dojoId: dojo.id, myDinozId: dinozId, opponentId: 1, challenge: 'c', victory: true, achieved: true }
	});
	await prisma.tournamentTeam.create({ data: { dinoz: { connect: { id: dinozId } } } });
	await prisma.mtDungeonProgress.create({ data: { userId, leaderDinozId: dinozId, dungeonId: 'd' } });
	await prisma.mtDungeonRun.create({ data: { userId, leaderDinozId: dinozId, mapId: 'd_0', x: 0, y: 0, l: 0 } });
	await prisma.clanBattleDinoz.create({
		data: { battleId: battle.id, dinozId, side: 'left', x: 0, y: 0, moves: 0, movesSince: date, state: 'dead' }
	});
	await prisma.directFightReceipt.create({
		data: { operationId: randomUUID(), userId, dinozId, autoReequip: false, result: {} }
	});
	await prisma.pepperMissionReceipt.create({
		data: {
			operationId: randomUUID(),
			userId,
			dinozId,
			missionId: 1,
			missionKey: 'm',
			progression: 0,
			action: 'manual',
			result: {}
		}
	});
	await prisma.offer.create({
		data: { sellerId: userId, sellerName: 'x', endDate: date, dinozId, total: 1000, status: 'CLAIMED' }
	});
	await prisma.gameLog.createMany({
		data: [
			{ type: 'Fight', retention: 'TEMPORARY', userId, dinozId },
			{ type: 'OfferNew', retention: 'TEMPORARY', userId, dinozId },
			{ type: 'AdminUpdateDinoz', retention: 'AUDIT', userId, dinozId }
		]
	});
}

describe('Demon shop cemetery', () => {
	it('shows the deadline, keeps the Dinoz until the 30 days are over and then deletes it', async () => {
		const player = await newPlayer();
		const { id } = player.dinoz;
		expect((await player.act('sacrifice', 0)).statusCode).toBe(200);
		const [sacrificed] = (await player.list()).sacrificed;
		expect(Math.abs(Date.parse(sacrificed.deletedAt!) - Date.now() - 30 * DAY)).toBeLessThan(MINUTE);
		expect(await purgeDemonCemetery()).toEqual([]);

		await age(id, 30 * DAY - MINUTE);
		expect(await purgeDemonCemetery()).toEqual([]);
		expect((await player.list()).sacrificed).toHaveLength(1);

		await age(id, 30 * DAY);
		// Lost from that moment on, even before the hourly task gets to it.
		expect((await player.list()).sacrificed).toEqual([]);
		expect((await player.act('recover', 1)).statusCode).toBe(409);
		expect(await player.tickets()).toBe(PRICE);
		expect(await purgeDemonCemetery()).toEqual([id]);
		expect(await alive(id)).toBe(false);
		expect(await player.tickets()).toBe(PRICE);
		expect(await prisma.ranking.findUnique({ where: { userId: player.user.id } })).toMatchObject({
			points: 0,
			dinozCount: 0
		});
		expect(await purgeDemonCemetery()).toEqual([]);
	});

	it('still recovers the Dinoz one minute before the deadline', async () => {
		const player = await newPlayer();
		await player.act('sacrifice', 0);
		await age(player.dinoz.id, 30 * DAY - MINUTE);
		expect((await player.act('recover', 1)).statusCode).toBe(200);
		// The old date no longer counts: it is a normal Dinoz again.
		expect(await purgeDemonCemetery(new Date(Date.now() + 365 * DAY))).toEqual([]);
		expect(await prisma.dinoz.findUnique({ where: { id: player.dinoz.id } })).toMatchObject({ state: null });
	});

	it('deletes everything of that Dinoz and touches nothing else in the whole database', async () => {
		const player = await newPlayer();
		const other = await newPlayer();
		const clanIds = await newClans();
		const { id } = player.dinoz;
		await player.act('sacrifice', 0);
		await other.act('sacrifice', 0);
		const sibling = await createTestDinoz({ userId: player.user.id, level: 5 });
		const recent = await createTestDinoz({ userId: player.user.id, level: 10, placeId: PlaceEnum.CIMETIERE });
		await prisma.dinoz.update({ where: { id: recent.id }, data: { state: 'sacrificed' } });
		await prisma.demonShopSacrifice.create({ data: { dinozId: recent.id, price: PRICE, version: 1 } });
		await fillDinoz(player.user.id, id, clanIds);
		await fillDinoz(player.user.id, sibling.id, clanIds);
		await fillDinoz(player.user.id, recent.id, clanIds);
		await fillDinoz(other.user.id, other.dinoz.id, clanIds);
		await age(id, 31 * DAY);
		await age(other.dinoz.id, 29 * DAY);

		const before = await readDatabase();
		expect(await purgeDemonCemetery()).toEqual([id]);
		const after = await readDatabase();

		const removed: Record<string, number> = {};
		const unlinked: Record<string, number> = {};
		const keys = ['id', 'dinozId', 'leaderDinozId', 'reportedDinozId', 'A'];
		for (const [table, rows] of before) {
			const now = new Set(after.get(table));
			const gone = rows.filter(row => !now.delete(row)).map(row => JSON.parse(row) as Record<string, unknown>);
			for (const row of gone) {
				expect(
					keys.some(key => row[key] === id && (key !== 'id' || table === 'Dinoz')),
					table
				).toBe(true);
			}
			// The only rows that change are records of the account that lose the link to the Dinoz.
			for (const row of now) {
				const next = JSON.parse(row) as Record<string, unknown>;
				const old = gone.splice(
					gone.findIndex(candidate => candidate.id === next.id),
					1
				)[0];
				expect(next, table).toEqual({ ...old, dinozId: null });
				unlinked[table] = (unlinked[table] ?? 0) + 1;
			}
			if (gone.length) removed[table] = gone.length;
		}
		expect(unlinked).toEqual({ Offer: 1, game_log: 2 });
		expect(Object.keys(removed).sort()).toEqual(
			[
				'ClanBattleDinoz',
				'DemonShopSacrifice',
				'Dinoz',
				'DinozCatch',
				'DirectFightReceipt',
				'DojoOpponents',
				'DojoTeam',
				'MtDungeonProgress',
				'MtDungeonRun',
				'PepperMissionReceipt',
				'Report',
				'_DinozToTournamentTeam',
				'clinic_treatment',
				'dinoz_concentration',
				'dinoz_item',
				'dinoz_mine',
				'dinoz_mission',
				'dinoz_skill',
				'dinoz_skill_unlockable',
				'dinoz_status',
				'dinoz_surgery',
				'game_log'
			].sort()
		);
		expect(Object.values(removed).every(count => count === 1)).toBe(true);
	});

	it('waits for a clan battle that is not over yet', async () => {
		const player = await newPlayer();
		await player.act('sacrifice', 0);
		await age(player.dinoz.id, 31 * DAY);
		const battle = await newBattle(await newClans(), null);
		await prisma.clanBattleDinoz.create({
			data: {
				battleId: battle.id,
				dinozId: player.dinoz.id,
				side: 'left',
				x: 0,
				y: 0,
				moves: 0,
				movesSince: new Date(),
				state: 'left'
			}
		});
		expect(await purgeDemonCemetery()).toEqual([]);
		expect((await player.list()).sacrificed).toEqual([]);
		await prisma.clanBattle.update({ where: { id: battle.id }, data: { finishedAt: new Date() } });
		expect(await purgeDemonCemetery()).toEqual([player.dinoz.id]);
	});

	it('deletes nothing while the shop is closed', async () => {
		const player = await newPlayer();
		await player.act('sacrifice', 0);
		await age(player.dinoz.id, 31 * DAY);
		const open = gameConfig.world.activeFeatures;
		gameConfig.world.activeFeatures = open.filter(feature => feature !== 'demonShop');
		try {
			expect(await purgeDemonCemetery()).toEqual([]);
		} finally {
			gameConfig.world.activeFeatures = open;
		}
		expect(await alive(player.dinoz.id)).toBe(true);
	});

	it('makes a recovered Dinoz wait 48 hours before a new sacrifice, which starts its own 30 days', async () => {
		const player = await newPlayer();
		const { id } = player.dinoz;
		expect((await player.shop()).sacrifice).not.toHaveProperty('sacrificeAt');
		await player.act('sacrifice', 0);
		await age(id, 20 * DAY);
		expect((await player.act('recover', 1)).statusCode).toBe(200);

		const waiting = (await player.shop()).sacrifice!;
		expect(Math.abs(Date.parse(waiting.sacrificeAt!) - Date.now() - 48 * HOUR)).toBeLessThan(MINUTE);
		for (const passed of [0, 48 * HOUR - MINUTE]) {
			if (passed) await age(id, passed);
			const refused = await player.act('sacrifice', 2);
			expect(refused.statusCode).toBe(409);
			expect(refused.json()).toMatchObject({ code: 'demonShop.sacrificeWait' });
		}
		expect(await player.tickets()).toBe(0);
		expect(await prisma.dinoz.findUnique({ where: { id } })).toMatchObject({ state: null });

		await age(id, 48 * HOUR);
		expect((await player.shop()).sacrifice).not.toHaveProperty('sacrificeAt');
		expect((await player.act('sacrifice', 2)).statusCode).toBe(200);
		expect(await player.tickets()).toBe(PRICE);
		const [again] = (await player.list()).sacrificed;
		expect(Math.abs(Date.parse(again.deletedAt!) - Date.now() - 30 * DAY)).toBeLessThan(MINUTE);
	});

	it('does not make the other Dinoz of the player wait', async () => {
		const player = await newPlayer();
		await player.act('sacrifice', 0);
		await player.act('recover', 1);
		const second = await createTestDinoz({ userId: player.user.id, level: 10, placeId: PlaceEnum.CIMETIERE });
		const response = await server.inject({
			method: 'POST',
			url: '/api/shop/demon/' + second.id + '/sacrifice',
			headers: { cookie: await createFixturePlayerSession(player.user.id) },
			payload: { version: 0, price: PRICE }
		});
		expect(response.statusCode).toBe(200);
	});

	it('never charges for a Dinoz that is deleted at the same time', async () => {
		for (let round = 0; round < 6; round++) {
			const player = await newPlayer();
			const { id } = player.dinoz;
			await player.act('sacrifice', 0);
			// The deadline falls between both requests.
			await age(id, 30 * DAY - 40 + round * 12);
			const [recovery] = await Promise.all([
				player.act('recover', 1),
				new Promise(resolve => setTimeout(resolve, 45)).then(() => purgeDemonCemetery())
			]);
			await purgeDemonCemetery();
			const recovered = recovery.statusCode === 200;
			expect(await alive(id)).toBe(recovered);
			expect(await player.tickets()).toBe(recovered ? 0 : PRICE);
		}
	});

	it('is a task of the server that runs every hour', async () => {
		await ensureJobsExist();
		expect(await prisma.jobDefinition.findUnique({ where: { key: DEMON_CEMETERY_JOB_KEY } })).toMatchObject({
			type: 'INTERVAL',
			intervalMs: HOUR,
			enabled: true
		});
	});
});
