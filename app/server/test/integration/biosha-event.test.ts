/**
 * The Avengers, Bioshasday: one Biosha for the whole server, 20 attacks per player and day, the ranking,
 * and the news that open and close the event.
 */
import {
	BIOSHA_DAILY_ATTACKS,
	BIOSHA_DAY_MS,
	BIOSHA_DURATION_MS,
	BIOSHA_MAX_HP,
	type BioshaAttackResult,
	type BioshaResponse
} from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { CLAN_EGG_ITEM_IDS } from '@dinorpg/core/models/clan/clanEgg.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import type { FightResult } from '@dinorpg/core/models/fight/fightResult.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { NotificationType } from '@dinorpg/core/models/notif/notifType.js';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { advanceBioshaEvent, BIOSHA_EVENT_JOB_KEY, getBiosha } from '../../src/Biosha/Service/bioshaEvent.service.js';
import { dropBioshaEgg, rewardBioshaFighters } from '../../src/Biosha/Service/bioshaRewards.service.js';
import { ensureJobsExist } from '../../src/jobs/ensureJobs.js';
import { dispatchNewsAlerts } from '../../src/News/Service/newsAlerts.service.js';
import { listOfficialNews, setOfficialNewsLike } from '../../src/News/Service/officialNewsPublic.service.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createFixturePlayerSession } from '../helpers/player-session.js';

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
	return {
		user,
		leader,
		attack,
		hit: async () => (await attack()).json<FightResult & { biosha: BioshaAttackResult }>(),
		see: async () =>
			(
				await server.inject({ method: 'GET', url: `/api/biosha?dinozId=${leader.id}`, headers: { cookie } })
			).json<BioshaResponse>()
	};
}

const spend = (eventId: number, userId: string, day: number, dayAttacks: number) =>
	prisma.bioshaFighter.create({ data: { eventId, userId, day, dayAttacks, attacks: dayAttacks, damage: 10 } });

describe('attacks on Biosha', () => {
	it('takes the damage off the shared life, counts the attack and pays gold and XP without wounds', async () => {
		const event = await openEvent();
		const player = await newPlayer();
		const before = await prisma.dinoz.findUniqueOrThrow({ where: { id: player.leader.id } });
		const gold = await wallet(player.user.id, 'GOLD');
		const fight = await player.hit();
		expect(fight.biosha.damage).toBeGreaterThan(0);
		expect(fight).toMatchObject({ totalHpLost: 0, result: false });
		expect(fight.xpEarned).toBeGreaterThan(100);
		// One Dinoz: 430 to 790 of gold, three or ten times as much with luck.
		expect(fight.goldEarned).toBeGreaterThanOrEqual(430);
		expect(fight.goldEarned).toBeLessThanOrEqual(7900);
		expect((await wallet(player.user.id, 'GOLD')) - gold).toBe(fight.goldEarned);
		expect(JSON.stringify(fight.history)).toContain('biosha.taunts.');
		expect(fight.fighters.find(fighter => fighter.name === 'biosha')).toMatchObject({
			startingHp: BIOSHA_MAX_HP,
			maxHp: BIOSHA_MAX_HP
		});
		const { hp } = await prisma.bioshaEvent.findUniqueOrThrow({ where: { id: event.id } });
		expect(hp).toBe(BIOSHA_MAX_HP - fight.biosha.damage);
		expect(fight.biosha).toMatchObject({ hp, attacksLeft: 19, position: 1, totalDamage: fight.biosha.damage });
		const after = await prisma.dinoz.findUniqueOrThrow({ where: { id: player.leader.id } });
		expect(after).toMatchObject({ life: before.life, experience: before.experience + fight.xpEarned, fight: false });
		expect(await potionsOf(player.user.id)).toBe(50);
		expect((await player.see()).player).toMatchObject({ attacksLeft: 19, attacks: 1, damage: fight.biosha.damage });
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

	it('brings an egg of a rank one time in ten, never over the most one can hold', async () => {
		const { id: userId } = await createTestUser();
		const drop = (...rolls: number[]) => prisma.$transaction(tx => dropBioshaEgg(tx, userId, () => rolls.shift() ?? 0));
		expect(await drop(0.1)).toBeNull();
		expect(await drop(0.099, 0)).toBe('F');
		expect(await drop(0, 0.9999)).toBe('SSS');
		expect(await held(userId, CLAN_EGG_ITEM_IDS.F)).toBe(1);
		expect(await held(userId, CLAN_EGG_ITEM_IDS.SSS)).toBe(1);
		const { maxQuantity } = Object.values(itemList).find(item => item.itemId === CLAN_EGG_ITEM_IDS.F)!;
		await prisma.userItems.updateMany({ where: { userId }, data: { quantity: maxQuantity } });
		expect(await drop(0, 0)).toBeNull();
		expect(await held(userId, CLAN_EGG_ITEM_IDS.F)).toBe(maxQuantity);
	});

	it('starts each attack with the life he has left', async () => {
		await openEvent({ hp: 1234 });
		const fight = await (await newPlayer()).hit();
		expect(fight.fighters.find(fighter => fighter.name === 'biosha')).toMatchObject({
			startingHp: 1234,
			maxHp: BIOSHA_MAX_HP
		});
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
		expect((await player.attack(follower.id)).json()).toMatchObject({ code: 'biosha.followsLeader' });
	});

	it('gives 20 attacks per day of the event, and 20 more on the second one', async () => {
		const event = await openEvent({ hoursAgo: 2 });
		const player = await newPlayer();
		await spend(event.id, player.user.id, 0, BIOSHA_DAILY_ATTACKS - 1);
		expect((await player.hit()).biosha.attacksLeft).toBe(0);
		const refused = await player.attack();
		expect(refused.statusCode).toBe(409);
		expect(refused.json()).toMatchObject({ code: 'biosha.noAttacksLeft' });
		const today = await player.see();
		expect(today.player).toMatchObject({
			attacksLeft: 0,
			attacks: 20,
			nextAttacksAt: new Date(event.startAt.getTime() + BIOSHA_DAY_MS).toISOString()
		});

		const startAt = new Date(event.startAt.getTime() - BIOSHA_DAY_MS);
		await prisma.bioshaEvent.update({
			where: { id: event.id },
			data: { startAt, endAt: new Date(startAt.getTime() + BIOSHA_DURATION_MS) }
		});
		expect((await player.see()).player).toMatchObject({ attacksLeft: 20, nextAttacksAt: null });
		expect((await player.hit()).biosha.attacksLeft).toBe(19);
	});

	it('never lets a player go over 20 by attacking at the same time', async () => {
		const event = await openEvent();
		const player = await newPlayer();
		await spend(event.id, player.user.id, 0, BIOSHA_DAILY_ATTACKS - 2);
		const answers = await Promise.all(Array.from({ length: 6 }, () => player.attack()));
		expect(answers.filter(answer => answer.statusCode === 200)).toHaveLength(2);
		const record = await prisma.bioshaFighter.findFirstOrThrow();
		expect(record).toMatchObject({ dayAttacks: 20, attacks: 20 });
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
		// Closing again changes nothing.
		expect(await advanceBioshaEvent(null)).toEqual({ started: false, closed: 0 });
		expect((await players[0].see()).event).toMatchObject({ status: 'defeated', hp: 0 });
	});

	it('escapes when the 48 hours go by, and nobody can attack him any more', async () => {
		const event = await openEvent({ hoursAgo: 49, hp: 12_345 });
		const player = await newPlayer();
		expect((await player.attack()).json()).toMatchObject({ code: 'biosha.notActive' });
		expect(await advanceBioshaEvent(event.startAt)).toEqual({ started: false, closed: 1 });
		const [article] = await listOfficialNews(1, 'ES', []);
		expect(article).toMatchObject({ type: 'biosha_end', title: 'Biosha huye y DinoLegado sigue en pie' });
		expect(article.content).toMatch(/12.?345 puntos de vida/);
		expect((await player.see()).event).toMatchObject({ status: 'escaped', hp: 12_345 });
	});
});

describe('the prizes of the ranking', () => {
	it('gives each player the one of its position, once, without Golden Napodinos', async () => {
		const event = await openEvent({ hoursAgo: 49 });
		const players = await Promise.all(Array.from({ length: 7 }, () => createTestUser()));
		await prisma.bioshaFighter.createMany({
			data: players.map(({ id: userId }, index) => ({
				eventId: event.id,
				userId,
				damage: index === 6 ? 0 : 1000 - index,
				attacks: 30
			}))
		});
		const ticketsBefore = await wallet(players[0].id, 'TREASURE_TICKET');
		// Nothing is given while the event is not closed.
		expect(await rewardBioshaFighters()).toBe(0);
		await advanceBioshaEvent(null);
		const paid = await Promise.all([rewardBioshaFighters(), rewardBioshaFighters()]);
		expect(paid[0] + paid[1]).toBe(6);
		expect(await rewardBioshaFighters()).toBe(0);

		const prizes = async (userId: string) => ({
			feross: await held(userId, itemList[Item.FEROSS_EGG_CHRISTMAS].itemId),
			egg: await held(userId, itemList[Item.CHRISTMAS_EGG].itemId),
			christmas: await held(userId, itemList[Item.CHRISTMAS_TICKET].itemId),
			napodino: await held(userId, itemList[Item.GOLDEN_NAPODINO].itemId),
			tickets: (await wallet(userId, 'TREASURE_TICKET')) - ticketsBefore
		});
		const top = { feross: 1, egg: 1, christmas: 15, napodino: 0, tickets: 100 };
		expect(await prizes(players[0].id)).toEqual(top);
		expect(await prizes(players[4].id)).toEqual(top);
		expect(await prizes(players[5].id)).toEqual({ feross: 0, egg: 1, christmas: 10, napodino: 0, tickets: 75 });
		// Whoever took no life off him is not in the ranking.
		expect(await prizes(players[6].id)).toEqual({ feross: 0, egg: 0, christmas: 0, napodino: 0, tickets: 0 });
		const notices = await prisma.notification.findMany({ where: { type: NotificationType.BIOSHA_REWARD } });
		expect(notices.map(notice => notice.userId).sort()).toEqual(
			players
				.slice(0, 6)
				.map(player => player.id)
				.sort()
		);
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
			hp: 50_000,
			maxHp: 50_000,
			endAt: at(48).toISOString()
		});
		const translations = await prisma.newsTranslation.findMany({ orderBy: { lang: 'asc' } });
		expect(translations.map(text => text.lang).sort()).toEqual(['DE', 'EN', 'ES', 'FR']);
	});

	it('does not start once its two days are over', async () => {
		expect(await advanceBioshaEvent(startAt, at(48))).toEqual({ started: false, closed: 0 });
		expect(await prisma.bioshaEvent.count()).toBe(0);
	});

	it('shows the news of the hacker in the official news, with alerts and likes', async () => {
		const { id: userId } = await createTestUser();
		const started = new Date(Date.now() - HOUR);
		await advanceBioshaEvent(started);
		const [article] = await listOfficialNews(1, 'ES', []);
		expect(article).toMatchObject({ type: 'biosha_hack', title: 'The Avengers, Bioshasday' });
		for (const words of ['Aethry y Freenzy', 'Ethernal', 'Fuerzabruta', '48 horas', 'inevitable', '20 veces al día'])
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
