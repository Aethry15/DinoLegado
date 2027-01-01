/**
 * The duel of the wands with a real database: the Elemental Master and his wands, the bands found when fighting and moving, the
 * shield that the whole server wears down, the prize for everyone and the news that open and close it.
 */
import { randomUUID } from 'node:crypto';

import type { DialogPhaseResponse } from '@dinorpg/core/models/dialogs/dialogResponse.js';
import type { DinozFiche } from '@dinorpg/core/models/dinoz/dinozFiche.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { FighterType } from '@dinorpg/core/models/fight/fighterType.js';
import type { FightResult } from '@dinorpg/core/models/fight/fightResult.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { NotificationType } from '@dinorpg/core/models/notif/notifType.js';
import {
	type Wand,
	WAND_DUEL_DURATION_MS,
	WAND_DUEL_SPHERE_ITEMS,
	WAND_DUEL_TEASER_MS,
	type WandDuelClock,
	type WandDuelResponse,
	WANDS
} from '@dinorpg/core/models/wandDuel/wandDuel.js';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { GameLogType } from '../../../prisma/index.js';
import { ensureJobsExist } from '../../src/jobs/ensureJobs.js';
import { dispatchNewsAlerts } from '../../src/News/Service/newsAlerts.service.js';
import { listOfficialNews, setOfficialNewsLike } from '../../src/News/Service/officialNewsPublic.service.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import {
	advanceWandDuel,
	forgetWandDuel,
	WAND_DUEL_JOB_KEY
} from '../../src/WandDuel/Service/wandDuelEvent.service.js';
import { rewardWandDuelPlayers } from '../../src/WandDuel/Service/wandDuelRewards.service.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

/** Here luck is decided by each test. */
const luck = vi.hoisted(() => ({ band: 1, pistache: 0 }));
vi.mock('@dinorpg/core/models/wandDuel/wandDuel.js', async original => {
	const actual = await original<typeof import('@dinorpg/core/models/wandDuel/wandDuel.js')>();
	return Object.create(null, {
		...Object.getOwnPropertyDescriptors(actual),
		WAND_DUEL_BAND_CHANCE: { enumerable: true, get: () => luck.band },
		PISTACHE_CHANCE: { enumerable: true, get: () => luck.pistache }
	});
});

const HOUR = 3_600_000;
let server: FastifyInstance;

// These two tables of the news are made by hand on the real server: no migration creates them.
const handMadeTables = {
	game_news_image: '"newsId" integer PRIMARY KEY, image bytea, digest bytea',
	news_alert_delivery: 'campaign text PRIMARY KEY'
};
const madeHere: string[] = [];

beforeAll(async () => {
	server = await buildServer({ startBackgroundJobs: false });
	await server.ready();
	for (const [table, columns] of Object.entries(handMadeTables)) {
		const [{ exists }] = await prisma.$queryRaw<{ exists: boolean }[]>`
			SELECT to_regclass(${`public.${table}`}) IS NOT NULL AS exists`;
		if (exists) continue;
		await prisma.$executeRawUnsafe(`CREATE TABLE public.${table} (${columns})`);
		madeHere.push(table);
	}
});
afterAll(async () => {
	for (const table of madeHere) await prisma.$executeRawUnsafe(`DROP TABLE public.${table}`);
	await server.close();
});
beforeEach(async () => {
	await cleanDatabase();
	await prisma.secret.create({ data: { key: 'itinerant', value: String(PlaceEnum.NOWHERE) } });
	forgetWandDuel();
	Object.assign(luck, { band: 1, pistache: 0 });
	vi.stubEnv('WAND_DUEL_START_AT', 'off');
});
afterEach(() => vi.unstubAllEnvs());

/** A duel that started `hoursAgo` hours ago. */
async function openDuel({ hoursAgo = 1, partHp = 1_000, taken = {} as Partial<Record<Wand, number>> } = {}) {
	const startAt = new Date(Date.now() - hoursAgo * HOUR);
	const event = await prisma.wandDuelEvent.create({
		data: { startAt, endAt: new Date(startAt.getTime() + WAND_DUEL_DURATION_MS), partHp }
	});
	if (Object.keys(taken).length) {
		const { id: userId } = await createTestUser();
		await prisma.wandDuelPlayer.create({ data: { eventId: event.id, userId, wand: 'fire' } });
		await prisma.wandDuelHit.createMany({
			data: Object.entries(taken).map(([mask, damage]) => ({ eventId: event.id, userId, mask: mask as Wand, damage }))
		});
	}
	forgetWandDuel();
	return event;
}

const isHim = ({ actions }: DinozFiche) => actions.some(({ prop }) => prop === 'wand_duel');

/** A player whose Dinoz win every fight. */
async function newPlayer({ wand, dinoz = 1, placeId = PlaceEnum.COLLINES_ESCARPEES, eventId = 1 }: NewPlayer = {}) {
	const user = await createTestUser({ withTutorial: false });
	const team: Awaited<ReturnType<typeof createTestDinoz>>[] = [];
	for (let i = 0; i < dinoz; i++) {
		team.push(
			await createTestDinoz({
				userId: user.id,
				placeId,
				level: 20,
				life: 5_000,
				maxLife: 5_000,
				nbrUpFire: 60,
				nbrUpWood: 60,
				nbrUpWater: 60,
				nbrUpLightning: 60,
				nbrUpAir: 60,
				remaining: 50,
				canRename: false,
				display: `0${randomUUID().replaceAll('-', '').slice(0, 15)}`
			})
		);
	}
	const [leader, ...followers] = team;
	if (followers.length)
		await prisma.dinoz.updateMany({
			where: { id: { in: followers.map(({ id }) => id) } },
			data: { leaderId: leader.id }
		});
	if (wand) await prisma.wandDuelPlayer.create({ data: { eventId, userId: user.id, wand } });
	const headers = { cookie: await createFixturePlayerSession(user.id) };
	const call = async <T>(method: 'GET' | 'PUT' | 'POST', url: string, payload?: object) => {
		const response = await server.inject({ method, url, headers, payload });
		expect(response.statusCode, response.body).toBe(200);
		return response.json<T>();
	};
	return {
		user,
		team,
		leader,
		call,
		fight: () => call<FightResult>('PUT', `/api/fight/${leader.id}`, { dinozId: leader.id, operationId: randomUUID() }),
		move: (to: PlaceEnum) => call<FightResult>('PUT', '/api/dinoz/move', { dinozId: leader.id, placeId: to }),
		page: () => call<WandDuelResponse>('GET', '/api/wand-duel'),
		clock: () => call<WandDuelClock>('GET', '/api/wand-duel/clock'),
		/** Whether the Elemental Master is there to talk to: on the page of the Dinoz and in the menu of them all. */
		meets: async () => {
			const meets = isHim(await call<DinozFiche>('GET', `/api/dinoz/fiche/${leader.id}`));
			expect((await call<DinozFiche[]>('GET', '/api/dinoz/menu')).some(isHim)).toBe(meets);
			return meets;
		},
		/** Talks with him, following the given choices. */
		talk: async (...choices: string[]) => {
			const query = `?dinozId=${leader.id}`;
			let phase = await call<DialogPhaseResponse>('POST', `/api/dialog/wand_duel/start${query}`);
			for (const choice of choices) {
				const link = phase.links.find(({ id }) => id === choice);
				expect(link, `${choice} in ${phase.links.map(({ id }) => id)}`).toBeDefined();
				phase = await call<DialogPhaseResponse>('POST', `/api/dialog/wand_duel/links/${choice}${query}`, {
					phaseId: phase.phaseId,
					...(link!.sequenceProof && { sequenceProof: link!.sequenceProof })
				});
			}
			return phase;
		}
	};
}
interface NewPlayer {
	wand?: Wand;
	dinoz?: number;
	placeId?: PlaceEnum;
	eventId?: number;
}

const korgonsOf = (fight: FightResult) => fight.fighters.filter(({ display }) => display?.startsWith('kmask_'));
const wornDown = async () => {
	const { _sum } = await prisma.wandDuelHit.aggregate({ _sum: { damage: true } });
	return _sum.damage ?? 0;
};

describe('the wand of the Elemental Master', () => {
	const ids = (phase: DialogPhaseResponse) => phase.links.map(({ id }) => id);

	it('is given once to the account, and he is at the University only during the duel', async () => {
		const player = await newPlayer({ placeId: PlaceEnum.UNIVERSITE });
		expect(await player.meets()).toBe(false);
		expect(await player.clock()).toEqual({ startAt: null, endAt: null, wand: null });

		const event = await openDuel();
		expect(await player.meets()).toBe(true);
		expect(ids(await player.talk())).toEqual(['talk']);
		expect(ids(await player.talk('talk', 'plan'))).toEqual(['origin', 'take']);
		expect(await player.clock()).toEqual({ startAt: null, endAt: event.endAt.toISOString(), wand: null });
		const given = await player.talk('talk', 'take');
		const { wand } = await prisma.wandDuelPlayer.findFirstOrThrow({ where: { userId: player.user.id } });
		// Only the tip of the one that chose them lights up.
		expect(ids(given)).toEqual([wand]);
		expect(await player.clock()).toMatchObject({ wand });
		expect((await player.page()).player).toMatchObject({ wand, damage: 0, position: null });

		expect(ids(await player.talk())).toEqual(['again']);
		await player.talk('again');
		expect(await prisma.wandDuelPlayer.count()).toBe(1);
		await prisma.wandDuelEvent.update({ where: { id: event.id }, data: { endAt: new Date() } });
		expect(await player.meets()).toBe(false);
	});

	it('is still lent once the shield has fallen, and then he tells what keeps him awake', async () => {
		const { id } = await openDuel();
		await prisma.wandDuelEvent.update({ where: { id }, data: { brokenAt: new Date() } });
		const player = await newPlayer({ placeId: PlaceEnum.UNIVERSITE });
		expect(ids(await player.talk())).toEqual(['calm', 'doubt']);
		expect(ids(await player.talk('calm'))).toEqual(['take', 'doubt']);
		await player.talk('calm', 'take');
		expect(await prisma.wandDuelPlayer.count({ where: { wand: { not: null } } })).toBe(1);
		// Whoever has one hears it too, without being offered another.
		expect(ids(await player.talk())).toEqual(['again', 'doubt']);
		expect(ids(await player.talk('doubt'))).toEqual([]);
	});

	it('is at the University and nowhere else, without leaving his own place', async () => {
		await openDuel();
		expect(await (await newPlayer({ placeId: PlaceEnum.FOSSELAVE })).meets()).toBe(false);
		expect(await (await newPlayer({ placeId: PlaceEnum.PAPY_JOE })).meets()).toBe(false);
	});

	it('is looked up once for all the Dinoz of the account', async () => {
		await openDuel();
		const player = await newPlayer({ placeId: PlaceEnum.UNIVERSITE, dinoz: 3 });
		const query = vi.spyOn(pg.Client.prototype, 'query');
		const menu = await player.call<DinozFiche[]>('GET', '/api/dinoz/menu');
		const asked = query.mock.calls.filter(([statement]) => JSON.stringify(statement).includes('wand_duel_event'));
		query.mockRestore();
		expect(menu.filter(isHim)).toHaveLength(3);
		expect(asked).toHaveLength(1);
	});

	it('comes in all five elements, as many players with each one', async () => {
		await openDuel();
		const players = await Promise.all(Array.from({ length: 15 }, () => newPlayer({ placeId: PlaceEnum.UNIVERSITE })));
		await Promise.all(players.map(player => player.talk('talk', 'take')));
		const given = await prisma.wandDuelPlayer.groupBy({ by: ['wand'], _count: { _all: true } });
		expect(Object.fromEntries(given.map(({ wand, _count }) => [wand, _count._all]))).toEqual(
			Object.fromEntries(WANDS.map(wand => [wand, 3]))
		);
	});
});

describe('the bands', () => {
	it('wear the shield down in a fight, pay like the monsters, and all the Dinoz carry the same wand', async () => {
		await openDuel({ partHp: 137 });
		const player = await newPlayer({ wand: 'water', dinoz: 3 });
		const fight = await player.fight();
		const korgons = korgonsOf(fight);
		expect(korgons.length).toBeGreaterThanOrEqual(3);
		const { mask, beaten, damage, double, shield } = fight.wandDuel!;
		expect(new Set(korgons.map(({ wand }) => wand))).toEqual(new Set([mask]));
		expect(new Set(korgons.map(({ display }) => display))).toEqual(new Set([`kmask_${mask}`]));
		expect(fight.fighters.filter(({ type }) => type === FighterType.DINOZ).map(({ wand }) => wand)).toEqual(
			Array.from({ length: 3 }, () => 'water')
		);
		expect(fight.result).toBe(true);
		expect(beaten).toBe(korgons.length);
		expect(double).toBe(mask === 'water');
		expect(damage).toBe(beaten * (double ? 2 : 1));
		expect(await wornDown()).toBe(damage);
		expect(shield.find(({ wand }) => wand === mask)!.life).toBeLessThan(100);
		expect(shield.filter(({ life }) => life === 100)).toHaveLength(4);
		expect(fight.xpEarned).toBeGreaterThan(0);
		expect(fight.goldEarned).toBeGreaterThan(0);

		forgetWandDuel();
		const { duel, ranking, player: own } = await player.page();
		expect(duel).toMatchObject({ status: 'active', shield, duelists: 1 });
		expect(own).toEqual({ wand: 'water', damage, fights: 1, position: 1 });
		expect(ranking).toEqual([
			{ position: 1, userId: player.user.id, name: player.user.name, wand: 'water', damage, fights: 1 }
		]);
		// Nobody is told how many Korgons it takes.
		expect(JSON.stringify({ duel, fight: fight.wandDuel })).not.toContain('137');
	});

	it('turn up on the move too, alone and in a group', async () => {
		await openDuel();
		for (const dinoz of [1, 3]) {
			const player = await newPlayer({ wand: 'wood', dinoz, placeId: PlaceEnum.DINOVILLE });
			const fight = await player.move(PlaceEnum.UNIVERSITE);
			expect(fight.wandDuel!.beaten).toBe(korgonsOf(fight).length);
			expect(korgonsOf(fight).length).toBeGreaterThanOrEqual(3);
			const moved = await prisma.dinoz.findMany({ where: { userId: player.user.id }, select: { placeId: true } });
			expect(moved).toEqual(Array.from({ length: dinoz }, () => ({ placeId: PlaceEnum.UNIVERSITE })));
		}
	});

	it('give back the same fight when it is asked for again, without wearing the shield down twice', async () => {
		await openDuel();
		const player = await newPlayer({ wand: 'fire' });
		const operationId = randomUUID();
		const ask = () =>
			player.call<FightResult>('PUT', `/api/fight/${player.leader.id}`, { dinozId: player.leader.id, operationId });
		const first = await ask();
		const worn = await wornDown();
		expect(await ask()).toEqual(first);
		expect(first.wandDuel).toBeDefined();
		expect(await wornDown()).toBe(worn);
		expect(await prisma.wandDuelHit.count()).toBe(1);
	});

	it('never meet anyone without a wand, nor once the duel is over', async () => {
		const event = await openDuel();
		const without = await (await newPlayer()).fight();
		expect(without.wandDuel).toBeUndefined();
		expect(without.fighters.some(({ wand }) => wand)).toBe(false);
		const player = await newPlayer({ wand: 'air' });
		await prisma.wandDuelEvent.update({ where: { id: event.id }, data: { endAt: new Date() } });
		forgetWandDuel();
		const late = await player.fight();
		expect(late.wandDuel).toBeUndefined();
		expect(late.fighters.some(({ wand }) => wand)).toBe(false);
		expect(await wornDown()).toBe(0);
	});

	it('only wear masks of the parts that still stand', async () => {
		await openDuel({ partHp: 10, taken: { fire: 10, water: 12, lightning: 10, wood: 11 } });
		const player = await newPlayer({ wand: 'fire' });
		for (let i = 0; i < 3; i++) expect((await player.fight()).wandDuel!.mask).toBe('air');
	});

	it('never get in the way of a mission that asks for certain monsters, not even one of a follower', async () => {
		await openDuel();
		const player = await newPlayer({ wand: 'fire', dinoz: 2 });
		const { id: dinozId } = player.team[1];
		const { id } = await prisma.dinozMissions.create({
			data: { dinozId, missionKey: 'kilgou', progression: 1, tracking: 0 }
		});
		const mission = () => prisma.dinozMissions.findUniqueOrThrow({ where: { id } });
		// Six goupignons or wolves: every fight brings some, as on any other day, and the wands still double the damage.
		let killed = 0;
		while ((await mission()).progression === 1) {
			const fight = await player.fight();
			expect(fight.wandDuel).toBeUndefined();
			expect(fight.fighters.find(({ type }) => type === FighterType.DINOZ)!.wand).toBe('fire');
			const { progression, tracking } = await mission();
			if (progression === 1) expect(tracking).toBeGreaterThan(killed);
			killed = tracking;
		}
		// It only has to go back and tell: the bands turn up again.
		expect((await player.fight()).wandDuel).toBeDefined();
		expect(await wornDown()).toBeGreaterThan(0);
	});

	it('do not turn up on the move either while a mission asks for certain monsters', async () => {
		await openDuel();
		const player = await newPlayer({ wand: 'wood', placeId: PlaceEnum.DINOVILLE });
		await prisma.dinozMissions.create({
			data: { dinozId: player.leader.id, missionKey: 'kilwlf', progression: 0, tracking: 0 }
		});
		const fight = await player.move(PlaceEnum.UNIVERSITE);
		expect(fight.fighters.length).toBeGreaterThan(1);
		expect(fight.wandDuel).toBeUndefined();
	});

	it('count as the monsters they stand in for when a mission takes any monster', async () => {
		await openDuel();
		const player = await newPlayer({ wand: 'air' });
		const { id } = await prisma.dinozMissions.create({
			data: { dinozId: player.leader.id, missionKey: 'bigpch', progression: 0, tracking: 0 }
		});
		const fight = await player.fight();
		const { tracking } = await prisma.dinozMissions.findUniqueOrThrow({ where: { id } });
		expect(tracking).toBeGreaterThan(0);
		expect(tracking).toBeLessThanOrEqual(fight.wandDuel!.beaten);
	});
});

describe('the Dinoz changed into Pistache', () => {
	it('are seen so in their fights from the next one on, and nowhere else', async () => {
		await openDuel();
		luck.pistache = 1;
		const player = await newPlayer({ wand: 'fire', dinoz: 3 });
		// Strong enough to win, but not before the Korgons play.
		await prisma.dinoz.updateMany({
			where: { userId: player.user.id },
			data: { nbrUpFire: 8, nbrUpWood: 8, nbrUpWater: 8, nbrUpLightning: 8, nbrUpAir: 8 }
		});
		let changed: { dinozId: number }[] = [];
		for (let i = 0; i < 10 && !changed.length; i++) {
			const fight = await player.fight();
			changed = await prisma.wandDuelPistache.findMany({ select: { dinozId: true } });
			const told = fight.history.flatMap(step => (step.action === 'enchant' ? [step.fighter.id] : []));
			expect(told.sort()).toEqual(changed.map(({ dinozId }) => dinozId).sort());
			expect(fight.fighters.some(({ look }) => look)).toBe(false);
		}
		expect(changed.length).toBeGreaterThan(0);
		const displays = player.team.filter(({ id }) => changed.some(({ dinozId }) => dinozId === id)).map(d => d.display);
		luck.pistache = 0;
		const next = await player.fight();
		expect(
			next.fighters
				.filter(({ look }) => look === 'pistache')
				.map(({ display }) => display)
				.sort()
		).toEqual(displays.sort());
		// Out of them it is still the Dinoz it was.
		const same = await prisma.dinoz.findMany({
			where: { userId: player.user.id },
			select: { id: true, display: true }
		});
		expect(new Map(same.map(({ id, display }) => [id, display]))).toEqual(
			new Map(player.team.map(({ id, display }) => [id, display]))
		);
	});
});

describe('the end of the duel', () => {
	const notices = () =>
		prisma.notification.findMany({
			where: { type: NotificationType.WAND_DUEL_REWARD },
			select: { userId: true, content: true }
		});
	const held = async (userId: string, items: readonly Item[]) => {
		const ids = items.map(item => itemList[item].itemId);
		const stock = await prisma.userItems.findMany({ where: { userId, itemId: { in: ids } } });
		return stock.reduce((sum, { quantity }) => sum + quantity, 0);
	};
	const prizeOf = async (userId: string) => ({
		spheres: await held(userId, WAND_DUEL_SPHERE_ITEMS),
		napodinos: await held(userId, [Item.GOLDEN_NAPODINO])
	});

	it('comes when the fifth part breaks: no more bands, one news, and the wands go on', async () => {
		await openDuel({ partHp: 10, taken: { fire: 10, water: 10, lightning: 10, wood: 10, air: 8 } });
		const player = await newPlayer({ wand: 'fire' });
		expect(await advanceWandDuel(null, null)).toEqual({ announced: false, started: false, closed: 0 });
		const last = await player.fight();
		expect(last.wandDuel!.shield.every(({ life }) => life === 0)).toBe(true);
		expect((await player.page()).duel).toMatchObject({ status: 'won' });
		expect(await advanceWandDuel(null, null)).toEqual({ announced: false, started: false, closed: 1 });
		expect(await advanceWandDuel(null, null)).toEqual({ announced: false, started: false, closed: 0 });
		expect(await player.clock()).toEqual({ startAt: null, endAt: expect.any(String), wand: 'fire' });

		const after = await player.fight();
		expect(after.wandDuel).toBeUndefined();
		expect(after.fighters.find(({ type }) => type === FighterType.DINOZ)!.wand).toBe('fire');
		const news = await listOfficialNews(1, 'ES', []);
		expect(news).toHaveLength(1);
		expect(news[0]).toMatchObject({ type: 'wand_duel_end', title: '¡El escudo de los Korgons ha caído!' });
		expect(news[0].content).toContain('Entre todos los que colaboraron');
		expect(news[0].content).toMatch(/^1\. /m);
		expect(news[0].content).toContain('1 Napodino de oro y 2 esferas elementales al azar');
	});

	it('pays two spheres and a gold Napodino to every account of the server, once each', async () => {
		const taken = Object.fromEntries(WANDS.map(wand => [wand, 10]));
		const event = await openDuel({ partHp: 10, taken });
		const players = await Promise.all(Array.from({ length: 6 }, () => createTestUser()));
		const everyone = await prisma.user.findMany({ select: { id: true } });
		// Nothing until it is written down that it fell.
		expect(await rewardWandDuelPlayers()).toBe(0);
		await advanceWandDuel(null, null);
		const late = await createTestUser();
		await prisma.user.update({ where: { id: late.id }, data: { createdDate: new Date(Date.now() + HOUR) } });

		// Two rounds at the same time that cannot pay everyone: the next ones go on.
		const paid = await Promise.all([rewardWandDuelPlayers(new Date(), 4), rewardWandDuelPlayers(new Date(), 4)]);
		expect(paid[0] + paid[1]).toBe(4);
		expect(await rewardWandDuelPlayers(new Date(), 4)).toBe(everyone.length - 4);
		expect(await rewardWandDuelPlayers()).toBe(0);
		for (const { id } of everyone) expect(await prizeOf(id)).toEqual({ spheres: 2, napodinos: 1 });
		expect(await prizeOf(late.id)).toEqual({ spheres: 0, napodinos: 0 });
		expect((await notices()).map(({ userId }) => userId).sort()).toEqual(everyone.map(({ id }) => id).sort());
		for (const { userId, content } of await notices()) {
			const rewards = JSON.parse(content) as { value: number; quantity: number }[];
			expect(rewards.reduce((sum, { quantity }) => sum + quantity, 0)).toBe(3);
			expect(rewards).toContainEqual(expect.objectContaining({ value: Item.GOLDEN_NAPODINO, quantity: 1 }));
			for (const { value, quantity } of rewards) {
				const stock = await prisma.userItems.findUnique({ where: { itemId_userId: { itemId: value, userId } } });
				expect(stock?.quantity).toBe(quantity);
			}
		}
		expect((await prisma.wandDuelEvent.findUniqueOrThrow({ where: { id: event.id } })).rewardedAt).not.toBeNull();
		expect(players).toHaveLength(6);
	});

	it('gives nothing if the shield holds until the last hour', async () => {
		await openDuel({ hoursAgo: 49, partHp: 10, taken: { fire: 10, air: 9 } });
		const player = await newPlayer({ wand: 'fire' });
		expect((await player.page()).duel).toMatchObject({ status: 'lost' });
		expect(await advanceWandDuel(null, null)).toEqual({ announced: false, started: false, closed: 1 });
		const [article] = await listOfficialNews(1, 'ES', []);
		expect(article).toMatchObject({ type: 'wand_duel_end', title: 'Los Korgons Vengadores escapan con su escudo' });
		expect(article.content).not.toContain('esferas');
		expect(await rewardWandDuelPlayers()).toBe(0);
		expect(await notices()).toEqual([]);
		expect(await prisma.wandDuelEvent.count({ where: { rewardedAt: null } })).toBe(0);
	});
});

describe('the teaser of the duel', () => {
	const startAt = new Date('2027-01-09T05:00:00Z');
	const before = (ms: number) => new Date(startAt.getTime() - ms);
	const published = () => prisma.news.findMany({ select: { slug: true, type: true, publishedAt: true } });

	it('comes out once, on January 4, and moving the date does not repeat it', async () => {
		const early = before(WAND_DUEL_TEASER_MS + 1);
		expect(await advanceWandDuel(startAt, null, early)).toEqual({ announced: false, started: false, closed: 0 });
		expect(await published()).toEqual([]);
		const onTime = before(WAND_DUEL_TEASER_MS);
		expect(onTime).toEqual(new Date('2027-01-04T00:00:00-05:00'));
		expect(await advanceWandDuel(startAt, null, onTime)).toEqual({ announced: true, started: false, closed: 0 });
		expect(await advanceWandDuel(startAt, null, before(HOUR))).toMatchObject({ announced: false });
		expect(await advanceWandDuel(before(-72 * HOUR), null, startAt)).toMatchObject({ announced: false });
		expect(await published()).toEqual([
			{ slug: expect.stringMatching(/teaser-1$/), type: 'wand_duel_teaser', publishedAt: onTime }
		]);
		const translations = await prisma.newsTranslation.findMany();
		expect(translations.map(({ lang }) => lang).sort()).toEqual(['DE', 'EN', 'ES', 'FR']);
		expect(await prisma.wandDuelEvent.count()).toBe(0);
	});

	it('comes out as soon as it can if it is late, but not without a duel nor once it starts', async () => {
		await advanceWandDuel(null, null, before(HOUR));
		expect(await advanceWandDuel(startAt, null, startAt)).toEqual({ announced: false, started: true, closed: 0 });
		expect((await published()).map(({ type }) => type)).toEqual(['wand_duel_start']);
		// The next duel has its own.
		const next = new Date(startAt.getTime() + 30 * 24 * HOUR);
		const twoDays = new Date(next.getTime() - 48 * HOUR);
		expect(await advanceWandDuel(next, null, twoDays)).toMatchObject({ announced: true });
		expect((await published()).map(({ slug }) => slug)).toContainEqual(expect.stringMatching(/teaser-2$/));
	});

	it('shows in the official news, with its alert, and the start goes above it', async () => {
		await createTestUser();
		const start = new Date(Date.now() - 1_000);
		await advanceWandDuel(start, null, new Date(start.getTime() - HOUR));
		const [teaser] = await listOfficialNews(1, 'ES', []);
		expect(teaser).toMatchObject({ type: 'wand_duel_teaser', title: 'Han robado al Maestro Elemental' });
		expect(await dispatchNewsAlerts([])).toBe(1);
		await advanceWandDuel(start, null);
		expect((await listOfficialNews(1, 'ES', [])).map(({ type }) => type)).toEqual([
			'wand_duel_start',
			'wand_duel_teaser'
		]);
		expect(await dispatchNewsAlerts([])).toBe(1);
	});

	it('counts down for everyone, visitors too, from five days before until it opens', async () => {
		const player = await newPlayer();
		const visitor = async () => {
			const response = await server.inject({ method: 'GET', url: '/api/wand-duel/clock' });
			expect(response.statusCode, response.body).toBe(200);
			return response.json<WandDuelClock>();
		};
		const inHours = (hours: number) => {
			const moment = new Date(Date.now() + hours * HOUR).toISOString();
			vi.stubEnv('WAND_DUEL_START_AT', moment);
			return moment;
		};
		for (const hours of [24 * 5 - 1, 1, -1]) {
			const expected = { startAt: inHours(hours), endAt: null, wand: null };
			expect(await visitor()).toEqual(expected);
			expect(await player.clock()).toEqual(expected);
		}
		// Too early, or a duel that was never opened in its two days.
		for (const hours of [24 * 5 + 1, -49]) {
			inHours(hours);
			expect(await visitor()).toEqual({ startAt: null, endAt: null, wand: null });
		}
		inHours(-1);
		const { endAt } = await openDuel();
		expect(await visitor()).toEqual({ startAt: null, endAt: endAt.toISOString(), wand: null });
		// It is over, and the date was moved while it was on: that one never opens.
		await prisma.wandDuelEvent.updateMany({ data: { endAt: new Date(Date.now() - HOUR / 2) } });
		forgetWandDuel();
		expect(await visitor()).toEqual({ startAt: null, endAt: null, wand: null });
		// The rest of the duel is only for players.
		expect((await server.inject({ method: 'GET', url: '/api/wand-duel' })).statusCode).toBe(401);
	});
});

describe('the start of the duel', () => {
	const startAt = new Date('2027-01-09T05:00:00Z');
	const at = (hours: number) => new Date(startAt.getTime() + hours * HOUR);
	const partHp = async () => (await prisma.wandDuelEvent.findFirstOrThrow()).partHp;

	it('waits for its time and opens only one, with its news in the four languages', async () => {
		expect(await advanceWandDuel(startAt, null, at(-1))).toMatchObject({ started: false, closed: 0 });
		await prisma.news.deleteMany();
		expect(await advanceWandDuel(startAt, null, at(0))).toEqual({ announced: false, started: true, closed: 0 });
		expect(await advanceWandDuel(startAt, null, at(1))).toEqual({ announced: false, started: false, closed: 0 });
		// Nor by moving the date while it is on.
		expect(await advanceWandDuel(at(2), null, at(3))).toEqual({ announced: false, started: false, closed: 0 });
		expect(await prisma.wandDuelEvent.count()).toBe(1);
		const translations = await prisma.newsTranslation.findMany();
		expect(translations.map(({ lang }) => lang).sort()).toEqual(['DE', 'EN', 'ES', 'FR']);
	});

	it('does not start once its two days are over', async () => {
		expect(await advanceWandDuel(startAt, null, at(48))).toEqual({ announced: false, started: false, closed: 0 });
		expect(await prisma.wandDuelEvent.count()).toBe(0);
	});

	it('sizes the shield by the fights of the week before, unless the server fixes it', async () => {
		const { id: userId } = await createTestUser();
		const log = (type: GameLogType, hours: number, count: number) =>
			prisma.gameLog.createMany({
				data: Array.from({ length: count }, () => ({ userId, type, values: [], createdAt: at(hours) }))
			});
		await log(GameLogType.FightWon, -1, 3_000);
		await log(GameLogType.FightLost, -100, 1_000);
		await log(GameLogType.Fight, -167, 2_000);
		// Neither the older ones nor those of after it starts.
		await log(GameLogType.FightWon, -169, 500);
		await log(GameLogType.FightWon, 1, 500);
		await advanceWandDuel(startAt, null, at(2));
		expect(await partHp()).toBe(210);
		await prisma.wandDuelEvent.deleteMany();
		await prisma.news.deleteMany();
		await advanceWandDuel(startAt, 77, at(2));
		expect(await partHp()).toBe(77);
	});

	it('shows its news in the official ones, with alerts and likes', async () => {
		const { id: userId } = await createTestUser();
		await advanceWandDuel(new Date(Date.now() - HOUR), null);
		const [article] = await listOfficialNews(1, 'ES', []);
		expect(article).toMatchObject({ type: 'wand_duel_start', title: 'El duelo de las varitas' });
		expect(article.content).toContain('Maestro Elemental');
		expect(await dispatchNewsAlerts([])).toBe(1);
		expect(await setOfficialNewsLike(article.id, userId, true, [])).toMatchObject({ likes: 1 });
	});

	it('has its job on only until its days go by, or while there is one to close', async () => {
		const enabled = async () =>
			(await prisma.jobDefinition.findUnique({ where: { key: WAND_DUEL_JOB_KEY } }))?.enabled ?? false;
		const from = (hours: number) => ensureJobsExist(false, null, new Date(Date.now() + hours * HOUR));
		await ensureJobsExist();
		expect(await enabled()).toBe(false);
		await from(24 * 9);
		expect(await enabled()).toBe(true);
		await from(-49);
		expect(await enabled()).toBe(false);
		await openDuel({ hoursAgo: 49 });
		await from(-49);
		expect(await enabled()).toBe(true);
	});
});
