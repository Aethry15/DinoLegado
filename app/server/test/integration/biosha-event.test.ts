/**
 * Bioshas Atack: one Biosha for the whole server, attacked once every five minutes by each
 * player, the prize for everyone if he falls, and the news that open and close the event.
 */
import {
	BIOSHA_ATTACK_WAIT_MS,
	BIOSHA_DURATION_MS,
	BIOSHA_MAX_EGGS,
	BIOSHA_MAX_HP,
	type BioshaAttackResult,
	type BioshaClock,
	type BioshaResponse
} from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { CLAN_EGG_ITEM_IDS } from '@dinorpg/core/models/clan/clanEgg.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import type { FightResult } from '@dinorpg/core/models/fight/fightResult.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { NotificationType } from '@dinorpg/core/models/notif/notifType.js';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { advanceBioshaEvent, BIOSHA_EVENT_JOB_KEY, getBiosha } from '../../src/Biosha/Service/bioshaEvent.service.js';
import { rewardBioshaPlayers } from '../../src/Biosha/Service/bioshaRewards.service.js';
import { ensureJobsExist } from '../../src/jobs/ensureJobs.js';
import { dispatchNewsAlerts } from '../../src/News/Service/newsAlerts.service.js';
import { listOfficialNews, setOfficialNewsLike } from '../../src/News/Service/officialNewsPublic.service.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

// The second between two attacks is tried in bioshaQueue.test.ts: here it would only be waiting.
vi.mock('@dinorpg/core/models/biosha/bioshaEvent.js', async original => ({
	...(await original<typeof import('@dinorpg/core/models/biosha/bioshaEvent.js')>()),
	BIOSHA_ATTACK_GAP_MS: 20
}));

const HOUR = 3_600_000;
const DURATION_HOURS = BIOSHA_DURATION_MS / HOUR;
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
});

/** An event that started `hoursAgo` hours ago. */
function openEvent({ hoursAgo = 1, hp = BIOSHA_MAX_HP } = {}) {
	const startAt = new Date(Date.now() - hoursAgo * HOUR);
	return prisma.bioshaEvent.create({
		data: { startAt, endAt: new Date(startAt.getTime() + BIOSHA_DURATION_MS), maxHp: BIOSHA_MAX_HP, hp }
	});
}

const give = (userId: string, item: Item, quantity: number) =>
	prisma.userItems.create({ data: { userId, itemId: itemList[item].itemId, quantity } });
const held = async (userId: string, itemId: number) =>
	(await prisma.userItems.findUnique({ where: { itemId_userId: { itemId, userId } } }))?.quantity ?? 0;
const wallet = async (userId: string, type: 'GOLD' | 'TREASURE_TICKET') =>
	(await prisma.userWallet.findUnique({ where: { userId_type: { userId, type } } }))?.amount ?? 0;
const potionsOf = (userId: string) => held(userId, itemList[Item.POTION_IRMA].itemId);

async function newPlayer(dinoz: Partial<Parameters<typeof createTestDinoz>[0]> = {}) {
	const user = await createTestUser();
	const leader = await createTestDinoz({
		userId: user.id,
		placeId: PlaceEnum.FORCEBRUT,
		// At 50, 60 and 70 a Dinoz earns no XP in any fight until its limit is broken.
		level: 59,
		life: 300,
		maxLife: 300,
		canRename: false,
		remaining: 0,
		nbrUpFire: 60,
		nbrUpWood: 60,
		nbrUpWater: 60,
		nbrUpLightning: 60,
		nbrUpAir: 60,
		...dinoz
	});
	await give(user.id, Item.POTION_IRMA, 50);
	const cookie = await createFixturePlayerSession(user.id);
	const attack = (id = leader.id, potions = 100) =>
		server.inject({ method: 'POST', url: `/api/biosha/fight/${id}`, headers: { cookie }, payload: { potions } });
	/** As if the five minutes had gone by. */
	const rest = () => prisma.bioshaFighter.updateMany({ where: { userId: user.id }, data: { attackedAt: null } });
	return {
		user,
		leader,
		attack,
		rest,
		hit: async () => (await rest(), await attack()).json<FightResult & { biosha: BioshaAttackResult }>(),
		see: async () =>
			(
				await server.inject({ method: 'GET', url: `/api/biosha?dinozId=${leader.id}`, headers: { cookie } })
			).json<BioshaResponse>()
	};
}

describe('attacks on Biosha', () => {
	it('takes the damage off the shared life, counts the attack and pays gold and XP without wounds', async () => {
		const event = await openEvent();
		const player = await newPlayer();
		const before = await prisma.dinoz.findUniqueOrThrow({ where: { id: player.leader.id } });
		const gold = await wallet(player.user.id, 'GOLD');
		const fight = await player.hit();
		expect(fight.biosha.damage).toBeGreaterThan(0);
		expect(fight).toMatchObject({ totalHpLost: 0, result: false });
		// Three times the 165 or so of an ordinary fight at this level.
		expect(fight.xpEarned).toBeGreaterThan(400);
		// One Dinoz: 430 to 790 of gold and 15 % more, three or ten times as much with luck.
		expect(fight.goldEarned).toBeGreaterThanOrEqual(494);
		expect(fight.goldEarned).toBeLessThanOrEqual(9085);
		expect((await wallet(player.user.id, 'GOLD')) - gold).toBe(fight.goldEarned);
		expect(JSON.stringify(fight.history)).toContain('biosha.taunts.');
		expect(fight.fighters.find(fighter => fighter.name === 'biosha')).toMatchObject({
			startingHp: BIOSHA_MAX_HP,
			maxHp: BIOSHA_MAX_HP
		});
		const { hp } = await prisma.bioshaEvent.findUniqueOrThrow({ where: { id: event.id } });
		expect(hp).toBe(BIOSHA_MAX_HP - fight.biosha.damage);
		expect(hp).toBeGreaterThan(0);
		expect(fight.biosha).toMatchObject({ position: 1, totalDamage: fight.biosha.damage });
		// The page draws his bar, but nobody is told how many points it is.
		const { event: seen } = await player.see();
		expect(seen?.life).toBe(Math.ceil((200 * hp) / BIOSHA_MAX_HP) / 2);
		expect(seen).not.toHaveProperty('hp');
		expect(seen).not.toHaveProperty('maxHp');
		const after = await prisma.dinoz.findUniqueOrThrow({ where: { id: player.leader.id } });
		expect(after).toMatchObject({ life: before.life, experience: before.experience + fight.xpEarned, fight: false });
		expect(await potionsOf(player.user.id)).toBe(50);
		expect((await player.see()).player).toMatchObject({ attacks: 1, damage: fight.biosha.damage });
	});

	it('spends the action, then the stored one, and then a potion for each Dinoz that has none', async () => {
		await openEvent();
		const player = await newPlayer();
		const follower = await createTestDinoz({
			userId: player.user.id,
			placeId: PlaceEnum.FORCEBRUT,
			canRename: false,
			remaining: 1
		});
		await prisma.dinoz.update({ where: { id: follower.id }, data: { leaderId: player.leader.id } });
		const cost = async () => (await player.see()).cost;
		const state = () =>
			prisma.dinoz.findMany({
				where: { userId: player.user.id },
				select: { fight: true, remaining: true },
				orderBy: { id: 'asc' }
			});
		expect(await cost()).toEqual({ dinoz: 2, potions: 0, stock: 50 });
		await player.hit();
		expect(await state()).toEqual([
			{ fight: false, remaining: 0 },
			{ fight: true, remaining: 0 }
		]);
		expect(await cost()).toEqual({ dinoz: 2, potions: 1, stock: 50 });
		await player.hit();
		expect(await cost()).toEqual({ dinoz: 2, potions: 2, stock: 49 });
		await player.hit();
		expect(await cost()).toEqual({ dinoz: 2, potions: 2, stock: 47 });
		expect((await state()).every(dinoz => !dinoz.fight && dinoz.remaining === 0)).toBe(true);
	});

	it('drinks no potion the player was not told about, and does not attack without them', async () => {
		const event = await openEvent();
		const player = await newPlayer({ fight: false });
		const told = await player.attack(player.leader.id, 0);
		expect(told.statusCode).toBe(409);
		expect(told.json()).toMatchObject({ code: 'biosha.costChanged' });
		expect(await potionsOf(player.user.id)).toBe(50);
		await prisma.userItems.deleteMany({ where: { userId: player.user.id } });
		const poor = await player.attack(player.leader.id, 1);
		expect(poor.statusCode).toBe(400);
		expect(poor.json()).toMatchObject({ code: 'notEnoughIrma' });
		expect(await prisma.bioshaFighter.count()).toBe(0);
		expect(await prisma.bioshaEvent.findUniqueOrThrow({ where: { id: event.id } })).toMatchObject({
			hp: BIOSHA_MAX_HP
		});
	});

	it('starts each attack with the life he has left', async () => {
		await openEvent({ hp: 1234 });
		const fight = await (await newPlayer()).hit();
		expect(fight.fighters.find(fighter => fighter.name === 'biosha')).toMatchObject({
			startingHp: 1234,
			maxHp: BIOSHA_MAX_HP
		});
	});

	it('pays 20 % more from a tenth of his life on, with his other look', async () => {
		const event = await openEvent({ hp: BIOSHA_MAX_HP / 2 });
		const player = await newPlayer();
		// The luck of the gold is the same in both attacks: neither the lowest nor the highest.
		const luck = vi.spyOn(Math, 'random').mockReturnValue(0.5);
		try {
			const normal = await player.hit();
			expect((await player.see()).event).toMatchObject({ finalPhase: false });
			await prisma.bioshaEvent.update({ where: { id: event.id }, data: { hp: BIOSHA_MAX_HP / 10 } });
			await prisma.dinoz.update({ where: { id: player.leader.id }, data: { experience: 0 } });
			const final = await player.hit();
			expect((await player.see()).event).toMatchObject({ finalPhase: true });
			expect(final.xpEarned / normal.xpEarned).toBeCloseTo(1.2, 1);
			expect(final.goldEarned / normal.goldEarned).toBeCloseTo(1.2, 2);
			const look = (fight: FightResult) => fight.fighters.find(fighter => fighter.name === 'biosha')?.display;
			expect([look(normal), look(final)]).toEqual(['', 'biosha_rage']);
		} finally {
			luck.mockRestore();
		}
	});

	it('takes off the shared life twice the damage in the last two days', async () => {
		await openEvent({ hoursAgo: DURATION_HOURS - 47 });
		const player = await newPlayer();
		const { biosha, history, fighters } = await player.hit();
		const boss = fighters.find(fighter => fighter.name === 'biosha')!;
		expect(biosha.damage).toBeGreaterThan(0);
		expect(biosha.damage % 2).toBe(0);
		const blows = history.flatMap(step =>
			step.action === 'hit' && step.target.id === boss.id && step.damage ? [step.damage] : []
		);
		expect(blows.length).toBeGreaterThan(0);
		expect(blows.every(damage => damage % 2 === 0)).toBe(true);
	});

	it('fights with the followers of the Dinoz', async () => {
		await openEvent();
		const player = await newPlayer();
		const follower = await createTestDinoz({
			userId: player.user.id,
			placeId: PlaceEnum.FORCEBRUT,
			canRename: false
		});
		await prisma.dinoz.update({ where: { id: follower.id }, data: { leaderId: player.leader.id } });
		const fight = await player.hit();
		expect(fight.fighters.filter(fighter => fighter.attacker).map(fighter => fighter.id)).toEqual(
			expect.arrayContaining([player.leader.id, follower.id])
		);
		await player.rest();
		expect((await player.attack(follower.id)).json()).toMatchObject({ code: 'biosha.followsLeader' });
	});

	it('lets a player attack once every five minutes, as many times as they want', async () => {
		await openEvent();
		// A weak one: alone, a strong Dinoz would end with him before.
		const player = await newPlayer({ nbrUpFire: 9, nbrUpWood: 9, nbrUpWater: 9, nbrUpLightning: 9, nbrUpAir: 9 });
		const ago = (ms: number) => prisma.bioshaFighter.updateMany({ data: { attackedAt: new Date(Date.now() - ms) } });
		expect((await player.see()).player).toMatchObject({ nextAttackAt: null });
		expect((await player.attack()).statusCode).toBe(200);
		const { nextAttackAt } = (await player.see()).player!;
		const wait = new Date(nextAttackAt!).getTime() - Date.now();
		expect(wait).toBeGreaterThan(BIOSHA_ATTACK_WAIT_MS - 30_000);
		expect(wait).toBeLessThanOrEqual(BIOSHA_ATTACK_WAIT_MS);

		// Too soon, nothing is spent. Neither with another Dinoz.
		await ago(BIOSHA_ATTACK_WAIT_MS - 10_000);
		const other = await createTestDinoz({ userId: player.user.id, placeId: PlaceEnum.FORCEBRUT, canRename: false });
		for (const id of [player.leader.id, other.id]) {
			const early = await player.attack(id);
			expect(early.statusCode).toBe(409);
			expect(early.json()).toMatchObject({ code: 'biosha.tooSoon' });
		}
		expect(await potionsOf(player.user.id)).toBe(50);
		expect(await prisma.bioshaFighter.findFirstOrThrow()).toMatchObject({ attacks: 1 });

		for (let attack = 2; attack <= 25; attack++) {
			await ago(BIOSHA_ATTACK_WAIT_MS + 1);
			expect((await player.attack()).statusCode).toBe(200);
		}
		expect((await player.see()).player).toMatchObject({ attacks: 25 });
		// The first one took the action of the Dinoz and the other 24 a potion each.
		expect(await potionsOf(player.user.id)).toBe(26);
	});

	it('never takes life from any Dinoz, even if Biosha knocks them all out', async () => {
		await openEvent();
		const player = await newPlayer({ level: 5, life: 7, maxLife: 90, nbrUpFire: 1, nbrUpWood: 1, nbrUpWater: 1 });
		const follower = await createTestDinoz({
			userId: player.user.id,
			placeId: PlaceEnum.FORCEBRUT,
			canRename: false,
			life: 3
		});
		await prisma.dinoz.update({ where: { id: follower.id }, data: { leaderId: player.leader.id } });
		for (let attack = 0; attack < 4; attack++) {
			const fight = await player.hit();
			expect(fight.history.filter(step => step.action === 'death').length).toBeGreaterThan(0);
			expect(fight).toMatchObject({ totalHpLost: 0, hpLost: [] });
		}
		const group = await prisma.dinoz.findMany({ where: { userId: player.user.id }, orderBy: { id: 'asc' } });
		expect(group.map(({ life }) => life)).toEqual([7, 3]);
		expect(group.every(({ state }) => state === null)).toBe(true);
	});

	it('keeps one attack of each player waiting, not several', async () => {
		await openEvent();
		const player = await newPlayer();
		const answers = await Promise.all(Array.from({ length: 4 }, () => player.attack()));
		expect(answers.filter(answer => answer.statusCode === 200)).toHaveLength(1);
		for (const answer of answers.filter(answer => answer.statusCode !== 200))
			expect(answer.json()).toMatchObject({ code: 'biosha.alreadyAttacking' });
		expect(await prisma.bioshaFighter.findFirstOrThrow()).toMatchObject({ attacks: 1 });
	});

	it('adds up the attacks of many players at the same time', async () => {
		const event = await openEvent();
		const players = await Promise.all(Array.from({ length: 8 }, () => newPlayer()));
		const fights = await Promise.all(players.map(player => player.hit()));
		const total = fights.reduce((sum, fight) => sum + fight.biosha.damage, 0);
		const { hp } = await prisma.bioshaEvent.findUniqueOrThrow({ where: { id: event.id } });
		expect(BIOSHA_MAX_HP - hp).toBe(total);
		const { ranking } = await players[0].see();
		expect(ranking).toHaveLength(8);
		expect(ranking.reduce((sum, row) => sum + row.damage, 0)).toBe(total);
		expect(ranking.map(row => row.damage)).toEqual(ranking.map(row => row.damage).sort((a, b) => b - a));
		expect(ranking.map(row => row.position)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
	});

	it('brings a rank egg 15 % of the time, three at most for each account in the whole event', async () => {
		const event = await openEvent();
		const player = await newPlayer({ nbrUpFire: 9, nbrUpWood: 9, nbrUpWater: 9, nbrUpLightning: 9, nbrUpAir: 9 });
		const eggs = async () =>
			(
				await prisma.userItems.aggregate({
					where: { userId: player.user.id, itemId: { in: Object.values(CLAN_EGG_ITEM_IDS) } },
					_sum: { quantity: true }
				})
			)._sum.quantity ?? 0;
		let found = 0;
		for (let attack = 0; attack < 200 && found < BIOSHA_MAX_EGGS; attack++) {
			await prisma.dinoz.update({ where: { id: player.leader.id }, data: { fight: true } });
			const { biosha } = await player.hit();
			if (biosha.eggRank) found++;
			expect(biosha.eggs).toBe(found);
		}
		expect(found).toBe(BIOSHA_MAX_EGGS);
		expect(await eggs()).toBe(BIOSHA_MAX_EGGS);
		expect((await player.see()).player).toMatchObject({ eggs: BIOSHA_MAX_EGGS });
		// As if luck never failed: there are no more, with any Dinoz.
		const luck = vi.spyOn(Math, 'random').mockReturnValue(0.01);
		await prisma.dinoz.update({ where: { id: player.leader.id }, data: { fight: true } });
		const last = await player.hit().finally(() => luck.mockRestore());
		expect(last.biosha).toMatchObject({ eggRank: null, eggs: BIOSHA_MAX_EGGS });
		expect(await eggs()).toBe(BIOSHA_MAX_EGGS);
		expect((await prisma.bioshaEvent.findUniqueOrThrow({ where: { id: event.id } })).hp).toBeGreaterThan(0);
	}, 60_000);

	it('refuses who cannot fight, without spending the attack', async () => {
		const player = await newPlayer();
		expect((await player.attack()).json()).toMatchObject({ code: 'biosha.notActive' });
		await openEvent();
		const away = await newPlayer({ placeId: PlaceEnum.DINOVILLE });
		expect((await away.attack()).json()).toMatchObject({ code: 'biosha.wrongPlace' });
		const dead = await newPlayer({ life: 0 });
		expect((await dead.attack()).json()).toMatchObject({ code: 'dead' });
		expect((await player.attack(away.leader.id)).json()).toMatchObject({ code: 'dinozNotFound' });
		expect(await prisma.bioshaFighter.count()).toBe(0);
		expect(await potionsOf(away.user.id)).toBe(50);
		expect(await prisma.dinoz.count({ where: { fight: false } })).toBe(0);
	});

	it('tells every page until when he is around, and nothing once he falls', async () => {
		const { user } = await newPlayer();
		const cookie = await createFixturePlayerSession(user.id);
		const clock = async () =>
			(await server.inject({ method: 'GET', url: '/api/biosha/clock', headers: { cookie } })).json<BioshaClock>();
		expect(await clock()).toEqual({ endAt: null, finalPhase: false });
		const event = await openEvent();
		expect(await clock()).toEqual({ endAt: event.endAt.toISOString(), finalPhase: false });
		await prisma.bioshaEvent.update({ where: { id: event.id }, data: { hp: BIOSHA_MAX_HP / 10 } });
		expect(await clock()).toEqual({ endAt: event.endAt.toISOString(), finalPhase: true });
		await prisma.bioshaEvent.update({ where: { id: event.id }, data: { hp: 0 } });
		expect(await clock()).toEqual({ endAt: null, finalPhase: false });
		expect((await server.inject({ method: 'GET', url: '/api/biosha/clock' })).statusCode).toBe(401);
	});

	it('shows the action only in Fuerzabruta and only while he is there', async () => {
		const player = await newPlayer();
		const actions = async () => {
			const cookie = await createFixturePlayerSession(player.user.id);
			const url = `/api/dinoz/fiche/${player.leader.id}`;
			return JSON.stringify((await server.inject({ method: 'GET', url, headers: { cookie } })).json());
		};
		expect(await actions()).not.toContain('"biosha"');
		const event = await openEvent();
		expect(await actions()).toContain('"biosha"');
		await prisma.dinoz.update({ where: { id: player.leader.id }, data: { placeId: PlaceEnum.DINOVILLE } });
		expect(await actions()).not.toContain('"biosha"');
		await prisma.dinoz.update({ where: { id: player.leader.id }, data: { placeId: PlaceEnum.FORCEBRUT } });
		await prisma.bioshaEvent.update({ where: { id: event.id }, data: { hp: 0 } });
		expect(await actions()).not.toContain('"biosha"');
	});
});

describe('the end of Biosha', () => {
	it('falls once, whoever attacks at the same time, and frees the admins in the news', async () => {
		const event = await openEvent({ hp: 5 });
		const players = await Promise.all(Array.from({ length: 5 }, () => newPlayer()));
		const answers = await Promise.all(players.map(player => player.attack()));
		const won = answers.filter(answer => answer.statusCode === 200);
		for (const answer of answers.filter(answer => answer.statusCode !== 200))
			expect(answer.json()).toMatchObject({ code: 'biosha.defeated' });
		const fights = won.map(answer => answer.json<FightResult & { biosha: BioshaAttackResult }>());
		expect(fights.reduce((sum, fight) => sum + fight.biosha.damage, 0)).toBe(5);
		expect(fights.filter(fight => fight.biosha.defeated)).toHaveLength(1);
		const saved = await prisma.bioshaEvent.findUniqueOrThrow({
			where: { id: event.id },
			include: { finisher: true }
		});
		expect(saved.hp).toBe(0);
		expect(saved.defeatedAt).not.toBeNull();
		expect(saved.closedAt).not.toBeNull();
		const news = await listOfficialNews(1, 'ES', []);
		expect(news).toHaveLength(1);
		expect(news[0]).toMatchObject({ type: 'biosha_end', title: '¡Biosha ha caído! DinoLegado está a salvo' });
		expect(news[0].content).toContain(`El golpe final fue de ${saved.finisher!.name}.`);
		expect(news[0].content).toContain(`- 1. ${saved.finisher!.name}: 5`);
		expect(news[0].content).toContain('El premio es para todo el servidor');
		// Closing again changes nothing.
		expect(await advanceBioshaEvent(null)).toEqual({ started: false, closed: 0 });
		expect((await players[0].see()).event).toMatchObject({ status: 'defeated', life: 0 });
	});

	it('escapes when his time goes by, and nobody can attack him any more', async () => {
		const event = await openEvent({ hoursAgo: DURATION_HOURS + 1, hp: 12_345 });
		const player = await newPlayer();
		expect((await player.attack()).json()).toMatchObject({ code: 'biosha.notActive' });
		expect(await advanceBioshaEvent(event.startAt)).toEqual({ started: false, closed: 1 });
		const [article] = await listOfficialNews(1, 'ES', []);
		expect(article).toMatchObject({ type: 'biosha_end', title: 'Biosha huye y DinoLegado sigue en pie' });
		expect(article.content).not.toMatch(/\d/);
		expect(article.content).not.toContain('premio');
		expect((await player.see()).event).toMatchObject({ status: 'escaped', life: 4.5 });
	});
});

describe('the prize for the whole server', () => {
	const prizes = async (userId: string) => ({
		egg: await held(userId, itemList[Item.KABUKI_EGG].itemId),
		christmas: await held(userId, itemList[Item.CHRISTMAS_TICKET].itemId),
		tickets: await wallet(userId, 'TREASURE_TICKET')
	});

	it('is the same for everyone when he falls, once, whether they attacked him or not', async () => {
		const event = await openEvent({ hp: 1 });
		const player = await newPlayer();
		// Their last blow brings no egg of its own: only the one of the prize is counted.
		await prisma.bioshaFighter.create({ data: { eventId: event.id, userId: player.user.id, eggs: BIOSHA_MAX_EGGS } });
		const others = await Promise.all(Array.from({ length: 6 }, () => createTestUser()));
		const everyone = [player.user, ...others];
		const { tickets } = await prizes(others[0].id);
		// Nothing is given while he stands.
		expect(await rewardBioshaPlayers()).toBe(0);
		expect((await player.hit()).biosha.defeated).toBe(true);
		const late = await createTestUser();
		await prisma.user.update({ where: { id: late.id }, data: { createdDate: new Date(Date.now() + HOUR) } });

		// Two rounds at the same time, that cannot pay everyone: the next ones go on.
		const paid = await Promise.all([rewardBioshaPlayers(new Date(), 4), rewardBioshaPlayers(new Date(), 4)]);
		expect(paid[0] + paid[1]).toBe(4);
		expect(await prisma.bioshaEvent.count({ where: { rewardedAt: null } })).toBe(1);
		expect(await rewardBioshaPlayers(new Date(), 4)).toBe(3);
		expect(await rewardBioshaPlayers()).toBe(0);

		const rankEggs = async (userId: string) =>
			prisma.userItems.findMany({
				where: { userId, itemId: { in: Object.values(CLAN_EGG_ITEM_IDS) } },
				select: { itemId: true, quantity: true }
			});
		for (const { id } of everyone) {
			expect(await held(id, itemList[Item.CHRISTMAS_EGG].itemId)).toBe(0);
			expect(await prizes(id)).toEqual({ egg: 1, christmas: 10, tickets: tickets + 50 });
			// One egg of a rank each, the one their notice says.
			const eggs = await rankEggs(id);
			expect(eggs).toEqual([{ itemId: expect.any(Number), quantity: 1 }]);
			const notice = await prisma.notification.findFirstOrThrow({
				where: { userId: id, type: NotificationType.BIOSHA_REWARD }
			});
			expect(notice.content).toContain(`"value":${eggs[0].itemId},"quantity":1`);
		}
		expect(await rankEggs(late.id)).toEqual([]);
		// Whoever arrived after he fell has none.
		expect(await prizes(late.id)).toMatchObject({ egg: 0, christmas: 0 });
		const notices = await prisma.notification.findMany({ where: { type: NotificationType.BIOSHA_REWARD } });
		expect(notices.map(notice => notice.userId).sort()).toEqual(everyone.map(({ id }) => id).sort());
		expect(await prisma.bioshaEvent.count({ where: { rewardedAt: null } })).toBe(0);
		// The ones who only got the prize do not count as fighters.
		expect((await player.see()).event).toMatchObject({ id: event.id, fighters: 1 });
	});

	it('is for nobody if he escapes', async () => {
		await openEvent({ hoursAgo: DURATION_HOURS + 1, hp: 5 });
		const { id } = await createTestUser();
		await advanceBioshaEvent(null);
		expect(await rewardBioshaPlayers()).toBe(0);
		expect(await prizes(id)).toMatchObject({ egg: 0, christmas: 0 });
		expect(await prisma.bioshaEvent.count({ where: { rewardedAt: null } })).toBe(0);
	});
});

describe('the start of the event', () => {
	const startAt = new Date('2026-12-28T23:00:00Z');
	const at = (hours: number) => new Date(startAt.getTime() + hours * HOUR);

	it('waits for its time, publishes the news once and never opens a second one', async () => {
		const { id: userId } = await createTestUser();
		expect(await advanceBioshaEvent(startAt, at(-1))).toEqual({ started: false, closed: 0 });
		expect((await getBiosha(userId, at(-1))).event).toBeNull();
		expect(await advanceBioshaEvent(startAt, at(0))).toEqual({ started: true, closed: 0 });
		expect(await advanceBioshaEvent(startAt, at(1))).toEqual({ started: false, closed: 0 });
		// Moving the date while it is on does not give him his life back.
		expect(await advanceBioshaEvent(at(2), at(3))).toEqual({ started: false, closed: 0 });
		expect(await prisma.bioshaEvent.count()).toBe(1);
		expect((await getBiosha(userId, at(1))).event).toMatchObject({
			status: 'active',
			life: 100,
			endAt: at(DURATION_HOURS).toISOString()
		});
		const translations = await prisma.newsTranslation.findMany({ orderBy: { lang: 'asc' } });
		expect(translations.map(text => text.lang).sort()).toEqual(['DE', 'EN', 'ES', 'FR']);
	});

	it('does not start once its days are over', async () => {
		expect(await advanceBioshaEvent(startAt, at(DURATION_HOURS))).toEqual({ started: false, closed: 0 });
		expect(await prisma.bioshaEvent.count()).toBe(0);
	});

	it('shows the news of the hacker in the official news, with alerts and likes', async () => {
		const { id: userId } = await createTestUser();
		const started = new Date(Date.now() - HOUR);
		await advanceBioshaEvent(started);
		const [article] = await listOfficialNews(1, 'ES', []);
		expect(article).toMatchObject({ type: 'biosha_hack', title: 'Bioshas Atack' });
		for (const words of [
			'Aethry y Freenzy',
			'Ethernal',
			'Fuerzabruta',
			'lo destruiré el ',
			'inevitable',
			'cada 5 minutos, todas las veces que quieran'
		])
			expect(article.content).toContain(words);
		expect(article.publishedAt.getTime()).toBe(started.getTime());
		expect(await dispatchNewsAlerts([])).toBe(1);
		expect(await setOfficialNewsLike(article.id, userId, true, [])).toMatchObject({ likes: 1 });
	});

	it('has its job on only with a date, or while there is an event to close', async () => {
		const enabled = async () =>
			(await prisma.jobDefinition.findUnique({ where: { key: BIOSHA_EVENT_JOB_KEY } }))?.enabled ?? false;
		await ensureJobsExist();
		expect(await enabled()).toBe(false);
		await ensureJobsExist(false, startAt);
		expect(await enabled()).toBe(true);
		await ensureJobsExist();
		expect(await enabled()).toBe(false);
		await openEvent();
		await ensureJobsExist();
		expect(await enabled()).toBe(true);
	});
});
