import { nextClanCastleWork } from '@dinorpg/core/models/clan/clanCastleWorks.js';
import {
	CLAN_WAR_HOLD_MANA,
	CLAN_WAR_RECIPE_MANA,
	CLAN_WAR_START_MANA,
	clanCastleCost,
	clanWarDeclarationCost,
	clanWarSeasonDates
} from '@dinorpg/core/models/clan/clanWar.js';
import type { ClanWarView } from '@dinorpg/core/models/clan/clanWarView.js';
import { ClanMemberRight } from '@dinorpg/core/models/enums/ClanMemberRight.js';
import { StatTracking } from '@dinorpg/core/models/enums/StatsTracking.js';
import type { FightStep } from '@dinorpg/core/models/fight/fightStep.js';
import { ingredientList } from '@dinorpg/core/models/ingredients/ingredientList.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { NotificationType } from '@dinorpg/core/models/notif/notifType.js';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
	addCastleGuard,
	advanceClanWar,
	assertNotGuardingCastle,
	attackClanCastle,
	buildClanCastle,
	castClanSpell,
	convertClanWarRecipe,
	createClanWarSeason,
	declareClanWar,
	getClanWar,
	orderCastleGuards,
	removeCastleGuard,
	startClanCastleWork
} from '../../src/Clan/Service/clanWar.service.js';
import { type DinozActionReads, singleDinozReads } from '../../src/Dinoz/Service/dinozActionReads.service.js';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

const HOUR = 60 * 60 * 1000;
const START = new Date('2027-02-01T20:00:00Z');
const season = clanWarSeasonDates(START);

const at = (hours: number) => vi.setSystemTime(START.getTime() + hours * HOUR);
type Handler = (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>;

async function call<T = ClanWarView>(handler: Handler, userId: string, body: object = {}, params: object = {}) {
	let sent: unknown;
	const reply = { header: vi.fn(), send: (value: unknown) => (sent = value) } as unknown as FastifyReply;
	await handler({ user: { id: userId }, body, params } as unknown as FastifyRequest, reply);
	return sent as T;
}
const view = async (userId: string, clanId: number) =>
	(await call<{ war: ClanWarView | null }>(getClanWar, userId, {}, { clanId })).war!;

async function createClan(name: string, players = 1, stock = 100_000) {
	const users = [];
	for (let i = 0; i < players; i++) users.push(await createTestUser());
	const clan = await prisma.clan.create({ data: { name, leaderId: users[0].id, langs: [] } });
	for (const user of users) {
		await prisma.user.update({ where: { id: user.id }, data: { clanId: clan.id, lastLogin: new Date() } });
		await prisma.clanMember.create({
			data: { clanId: clan.id, userId: user.id, dateJoin: new Date(START.getTime() - 24 * HOUR) }
		});
	}
	await prisma.clanIngredient.createMany({
		data: Object.values(ingredientList).map(({ ingredientId }) => ({ clanId: clan.id, ingredientId, quantity: stock }))
	});
	return { id: clan.id, leader: users[0].id, users: users.map(user => user.id) };
}

/** What the page of a Dinoz offers about the castles. */
const castlesOf = (userId: string, dinoz: Parameters<DinozActionReads['castles']>[0]) =>
	singleDinozReads(userId).castles(dinoz);
const castleOf = (clanId: number) => prisma.clanWarCastle.findFirstOrThrow({ where: { clanId } });
const strong = { level: 20, life: 5_000, maxLife: 5_000, nbrUpFire: 40, nbrUpAir: 40 };

/** Two clans with their castles, at war since the end of the truce. */
async function warOf(players = 1, rivalPlayers = players) {
	at(1);
	await prisma.clanWarSeason.create({ data: { startAt: START } });
	const own = await createClan('Alpha', players);
	const rival = await createClan('Bravo', rivalPlayers);
	for (const clan of [own, rival]) await call(buildClanCastle, clan.leader);
	at(49);
	await prisma.user.updateMany({ data: { lastLogin: new Date() } });
	await call(declareClanWar, own.leader, { clanId: rival.id });
	return { own, rival, war: await prisma.clanWar.findFirstOrThrow() };
}

beforeEach(async () => {
	await cleanDatabase();
	vi.useFakeTimers({ toFake: ['Date'] });
	at(-24);
});
afterEach(() => vi.useRealTimers());

describe('castle', () => {
	it('is built once, during the truce at the earliest, with ingredients of the treasure', async () => {
		const clan = await createClan('Alpha', 1, 30);
		await call(createClanWarSeason, clan.leader, { startAt: START.toISOString() });
		await expect(call(buildClanCastle, clan.leader)).rejects.toThrow('clanWar.closed');
		at(1);
		const war = await call(buildClanCastle, clan.leader);
		expect(war.castle).toMatchObject({ life: 300, castleMana: CLAN_WAR_START_MANA, savedMana: 0 });
		for (const { ingredientId, quantity } of clanCastleCost(1)) {
			expect(war.member?.treasure[ingredientId]).toBe(30 - quantity);
		}
		await expect(call(buildClanCastle, clan.leader)).rejects.toThrow('clanWar.alreadyBuilt');
	});

	it('cannot be paid without the ingredients, and nothing is taken', async () => {
		at(1);
		await prisma.clanWarSeason.create({ data: { startAt: START } });
		const clan = await createClan('Alpha', 5, 4);
		await expect(call(buildClanCastle, clan.leader)).rejects.toThrow('clanWar.notEnoughIngredients');
		expect(await prisma.clanIngredient.count({ where: { clanId: clan.id, quantity: 4 } })).toBe(34);
	});

	it('is run by the leader and by those given the right', async () => {
		at(1);
		await prisma.clanWarSeason.create({ data: { startAt: START } });
		const clan = await createClan('Alpha', 2);
		await expect(call(buildClanCastle, clan.users[1])).rejects.toThrow('clanWar.noRight');
		await prisma.clanMember.update({
			where: { userId: clan.users[1] },
			data: { rights: [ClanMemberRight.CLAN_WAR] }
		});
		expect((await call(buildClanCastle, clan.users[1])).castle).not.toBeNull();
	});

	it('turns the recipe into mana once a day', async () => {
		at(1);
		await prisma.clanWarSeason.create({ data: { startAt: START } });
		const clan = await createClan('Alpha');
		await call(buildClanCastle, clan.leader);
		const war = await call(convertClanWarRecipe, clan.leader);
		expect(war.castle?.castleMana).toBe(CLAN_WAR_START_MANA + CLAN_WAR_RECIPE_MANA);
		expect(war.member?.recipe.done).toBe(true);
		await expect(call(convertClanWarRecipe, clan.leader)).rejects.toThrow('clanWar.recipeDone');
		at(4);
		expect((await call(convertClanWarRecipe, clan.leader)).member?.recipe.done).toBe(true);
	});
});

describe('works of the castle', () => {
	it('are paid from the treasure, one at a time, and finished when their time comes', async () => {
		at(1);
		await prisma.clanWarSeason.create({ data: { startAt: START } });
		const clan = await createClan('Alpha', 2, 100);
		await expect(call(startClanCastleWork, clan.leader, { work: 'walls' })).rejects.toThrow('clanWar.noCastle');
		await call(buildClanCastle, clan.leader);
		await expect(call(startClanCastleWork, clan.users[1], { work: 'walls' })).rejects.toThrow('clanWar.noRight');
		await expect(call(startClanCastleWork, clan.leader, { work: 'towers' })).rejects.toThrow();

		const before = (await view(clan.leader, clan.id)).member!.treasure;
		const war = await call(startClanCastleWork, clan.leader, { work: 'walls' });
		for (const { ingredientId, quantity } of nextClanCastleWork([], 'walls')!.cost) {
			expect(war.member!.treasure[ingredientId]).toBe(before[ingredientId] - quantity);
		}
		const row = (seen: ClanWarView) => seen.member!.works.find(({ work }) => work === 'walls');
		expect(row(war)).toMatchObject({ level: 0, readyAt: new Date(START.getTime() + 25 * HOUR).toISOString() });
		await expect(call(startClanCastleWork, clan.leader, { work: 'armor' })).rejects.toThrow('clanWar.workUnderWay');

		at(26);
		const later = await view(clan.leader, clan.id);
		expect(row(later)).toMatchObject({ level: 1, readyAt: null });
		expect(later.castle).toMatchObject({ life: 350, maxLife: 350 });
		await call(startClanCastleWork, clan.leader, { work: 'armor' });
		expect(await castleOf(clan.id)).toMatchObject({ maxLife: 350, works: ['walls'], work: 'armor' });
	});

	it('are refused beyond the third level and without the ingredients', async () => {
		at(1);
		await prisma.clanWarSeason.create({ data: { startAt: START } });
		const clan = await createClan('Alpha', 1, 30);
		await call(buildClanCastle, clan.leader);
		await prisma.clanWarCastle.updateMany({ data: { works: ['armor', 'armor', 'armor', 'cage'] } });
		await expect(call(startClanCastleWork, clan.leader, { work: 'armor' })).rejects.toThrow('clanWar.workComplete');
		await expect(call(startClanCastleWork, clan.leader, { work: 'cage' })).rejects.toThrow('notEnoughIngredients');
		expect((await castleOf(clan.id)).work).toBeNull();
	});

	it('slow the raiders down, blunt their strikes and bring a monster out, until the castle falls', async () => {
		const { own, rival } = await warOf();
		const { placeId } = await castleOf(rival.id);
		const works = ['armor', 'armor', 'swamp', 'swamp', 'swamp', 'walls', 'builder', 'cage'];
		await prisma.clanWarCastle.updateMany({
			where: { clanId: rival.id },
			data: { works, maxLife: 350, life: 9, work: 'builder', workReadyAt: new Date(START.getTime() + 500 * HOUR) }
		});
		const raider = await createTestDinoz({ userId: own.leader, placeId, ...strong });
		const attack = () =>
			call<{ fightArchiveId: string }>(attackClanCastle, own.leader, { dinozId: raider.id, clanId: rival.id });

		const { fightArchiveId } = await attack();
		const archive = await prisma.fightArchive.findUniqueOrThrow({ where: { id: fightArchiveId } });
		const steps = JSON.parse(archive.steps) as FightStep[];
		expect(steps.find(step => step.action === 'castle')).toMatchObject({ armor: 2, ground: 3, repair: 1, cage: true });
		expect(steps.at(-1)).toEqual({ action: 'attackCastle', fid: raider.id, damage: 4 });
		const [monster] = (JSON.parse(archive.fighters) as { attacker: boolean; display: string }[]).filter(
			fighter => !fighter.attacker
		);
		expect(monster.display).toBe('goupi');
		expect(await prisma.clanWarAssault.findFirst()).toMatchObject({ defenders: 0, damage: 4 });
		// The swamp makes it rest for 30 minutes instead of 10.
		expect((await view(own.leader, own.id)).member?.fighters).toMatchObject([
			{ restsUntil: new Date(START.getTime() + 49.5 * HOUR).toISOString() }
		]);

		at(49.4);
		await expect(attack()).rejects.toThrow('clanWar.resting');
		at(49.5);
		expect((await view(own.leader, own.id)).member?.fighters).toMatchObject([{ restsUntil: null }]);
		await attack();
		await prisma.clanWarDinoz.updateMany({ data: { restsUntil: null } });
		await prisma.clanWarCastle.updateMany({ where: { clanId: rival.id }, data: { life: 3 } });
		await attack();
		expect(await castleOf(rival.id)).toMatchObject({ life: 0, maxLife: 300, works: [], work: null, workReadyAt: null });
		at(72);
		await advanceClanWar();
		expect(await castleOf(rival.id)).toMatchObject({ life: 300, rebuildAt: null });
	});
});

describe('morale', () => {
	/** A war where the rival's castle has a strong guard, and weak raiders of the other clan stand before it. */
	async function besieged(morale: number, raiders: number) {
		const { own, rival } = await warOf();
		const { placeId } = await castleOf(rival.id);
		const guard = await createTestDinoz({ userId: rival.leader, placeId, ...strong });
		await call(addCastleGuard, rival.leader, { dinozId: guard.id });
		await prisma.clanWarCastle.updateMany({ where: { clanId: rival.id }, data: { morale } });
		const group = [];
		for (let i = 0; i < raiders; i++) group.push(await createTestDinoz({ userId: own.leader, placeId, life: 10 }));
		const attack = (dinozId: number) => call(attackClanCastle, own.leader, { dinozId, clanId: rival.id });
		return { own, rival, placeId, group, attack };
	}

	it('rises with each assault driven back, then sends the next raiders away for 7 hours', async () => {
		const { own, rival, group, attack } = await besieged(50, 3);
		await attack(group[0].id);
		expect((await view(rival.leader, rival.id)).member?.morale).toBe(75);
		await attack(group[1].id);
		expect((await view(rival.leader, rival.id)).member?.morale).toBe(100);
		expect(await prisma.clanWarAssault.count({ where: { heroic: null } })).toBe(2);

		vi.spyOn(Math, 'random').mockReturnValue(0);
		await attack(group[2].id).finally(() => vi.mocked(Math.random).mockRestore());
		const assault = await prisma.clanWarAssault.findFirstOrThrow({ orderBy: { id: 'desc' } });
		expect(assault).toMatchObject({ heroic: 'farewell', won: false, damage: 0 });
		expect(await castleOf(rival.id)).toMatchObject({ morale: 0, life: 300 });
		const seen = await view(own.leader, own.id);
		expect(seen.wars[0].siege?.assaults[0].heroic).toBe('farewell');
		const sent = seen.member?.fighters.find(({ dinozId }) => dinozId === group[2].id);
		expect(sent).toMatchObject({ fallen: true, recoversAt: new Date(START.getTime() + 56 * HOUR).toISOString() });
		expect((await prisma.dinoz.findUniqueOrThrow({ where: { id: group[2].id } })).life).toBe(10);
		at(56);
		await attack(group[2].id);
		expect((await castleOf(rival.id)).morale).toBe(25);
	});

	it('brings a goblin that repairs the wall, and is lost with the castle', async () => {
		const { own, rival, placeId, attack } = await besieged(100, 0);
		await prisma.clanWarGuard.deleteMany();
		const guard = await createTestDinoz({ userId: rival.leader, placeId, life: 1 });
		await call(addCastleGuard, rival.leader, { dinozId: guard.id });
		await prisma.clanWarCastle.updateMany({ where: { clanId: rival.id }, data: { life: 100 } });
		const raider = await createTestDinoz({ userId: own.leader, placeId, ...strong });
		vi.spyOn(Math, 'random').mockReturnValue(0.55);
		await attack(raider.id).finally(() => vi.mocked(Math.random).mockRestore());
		expect(await prisma.clanWarAssault.findFirst()).toMatchObject({ heroic: 'repairs', damage: 6 });
		expect(await castleOf(rival.id)).toMatchObject({ life: 124, morale: 0 });

		await prisma.clanWarCastle.updateMany({ where: { clanId: rival.id }, data: { life: 5, morale: 75 } });
		await prisma.clanWarDinoz.updateMany({ data: { restsUntil: null } });
		await attack(raider.id);
		expect(await castleOf(rival.id)).toMatchObject({ life: 0, morale: 0 });
	});

	it('waits while the castle has nobody to be a hero', async () => {
		const { own, rival, placeId, attack } = await besieged(100, 0);
		await prisma.clanWarGuard.deleteMany();
		const raider = await createTestDinoz({ userId: own.leader, placeId, ...strong });
		await attack(raider.id);
		expect(await prisma.clanWarAssault.findFirst()).toMatchObject({ heroic: null, damage: 6 });
		expect((await castleOf(rival.id)).morale).toBe(100);
	});
});

describe('spells', () => {
	const setGold = (userId: string, amount: number) =>
		prisma.userWallet.upsert({
			where: { userId_type: { userId, type: 'GOLD' } },
			create: { userId, type: 'GOLD', amount },
			update: { amount }
		});
	const goldOf = async (userId: string) =>
		(await prisma.userWallet.findUniqueOrThrow({ where: { userId_type: { userId, type: 'GOLD' } } })).amount;

	it('are paid by whoever casts them, once a day or only once', async () => {
		at(1);
		await prisma.clanWarSeason.create({ data: { startAt: START } });
		const clan = await createClan('Alpha', 2);
		await setGold(clan.leader, 36_000);
		const cast = (spell: string, userId = clan.leader) => call(castClanSpell, userId, { spell });
		await expect(cast('drought')).rejects.toThrow('clanWar.noCastle');
		await call(buildClanCastle, clan.leader);
		await expect(cast('drought', clan.users[1])).rejects.toThrow('clanWar.noRight');
		await expect(cast('shield')).rejects.toThrow();

		const war = await cast('drought');
		const row = (seen: ClanWarView, spell: string) => seen.member!.spells.find(entry => entry.spell === spell);
		expect(row(war, 'drought')).toEqual({
			spell: 'drought',
			gold: 5_000,
			lasting: false,
			until: null,
			held: 1,
			blocked: 'today'
		});
		expect(await goldOf(clan.leader)).toBe(31_000);
		await expect(cast('drought')).rejects.toThrow('clanWar.spell.today');
		await expect(cast('victoryWind')).rejects.toThrow('notEnoughMoney');
		expect(await goldOf(clan.leader)).toBe(31_000);
		expect((await cast('red')).castle?.color).toBe(1);
		await expect(cast('red')).rejects.toThrow('clanWar.spell.active');

		at(25);
		expect(row(await cast('drought'), 'drought')).toMatchObject({ held: 2, blocked: 'today' });
		expect(await goldOf(clan.leader)).toBe(6_000);
		expect(await castleOf(clan.id)).toMatchObject({ spells: ['drought', 'red', 'drought'], daySpells: ['drought'] });
	});

	it('last a day when they are reinforcements, and may be cast again', async () => {
		at(1);
		await prisma.clanWarSeason.create({ data: { startAt: START } });
		const clan = await createClan('Alpha');
		await setGold(clan.leader, 60_000);
		await call(buildClanCastle, clan.leader);
		const cast = () => call(castClanSpell, clan.leader, { spell: 'reinforcements' });
		const row = (seen: ClanWarView) => seen.member!.spells.find(entry => entry.spell === 'reinforcements');
		const until = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
		expect(row(await cast())).toMatchObject({ held: 1, blocked: 'active', until });
		at(24.9);
		await expect(cast()).rejects.toThrow('clanWar.spell.active');
		at(25);
		expect(row(await view(clan.leader, clan.id))).toMatchObject({ held: 0, blocked: null, until: null });
		expect(row(await cast())).toMatchObject({ held: 1, blocked: 'active' });
		expect(await goldOf(clan.leader)).toBe(0);
	});

	it('are used up by an assault only when they do something, and outlive the castle', async () => {
		const { own, rival } = await warOf();
		const { placeId } = await castleOf(rival.id);
		for (let i = 0; i < 7; i++) {
			const guard = await createTestDinoz({ userId: rival.leader, placeId, ...strong });
			await call(addCastleGuard, rival.leader, { dinozId: guard.id });
		}
		const spells = ['terror', 'mercenaries', 'mercenaries', 'reinforcements', 'victoryWind', 'black', 'drought'];
		const reinforce = (hours: number) =>
			prisma.clanWarCastle.updateMany({
				where: { clanId: rival.id },
				data: { spells, reinforcedUntil: new Date(Date.now() + hours * 60 * 60 * 1000) }
			});
		await reinforce(1);
		const attack = async () => {
			const raider = await createTestDinoz({ userId: own.leader, placeId, life: 10 });
			const { fightArchiveId } = await call<{ fightArchiveId: string }>(attackClanCastle, own.leader, {
				dinozId: raider.id,
				clanId: rival.id
			});
			const archive = await prisma.fightArchive.findUniqueOrThrow({ where: { id: fightArchiveId } });
			const last = await prisma.clanWarAssault.findFirstOrThrow({ orderBy: { id: 'desc' } });
			return { steps: JSON.parse(archive.steps) as FightStep[], defenders: last.defenders };
		};
		const first = await attack();
		expect(first.defenders).toBe(3 + 1);
		expect(first.steps.find(step => step.action === 'castle')).toMatchObject({ color: 2 });
		// The mercenaries wait while the reinforcements last.
		expect(await castleOf(rival.id)).toMatchObject({ spells: spells.slice(0, -1), morale: 50 });

		await reinforce(0);
		// The lone attacker does not flee: it is the turn of the mercenaries, one cast for each assault.
		const left = ['terror', 'victoryWind', 'black'];
		expect((await attack()).defenders).toBe(4);
		expect((await castleOf(rival.id)).spells).toEqual(['terror', 'mercenaries', 'victoryWind', 'black']);
		expect((await attack()).defenders).toBe(4);
		expect((await attack()).defenders).toBe(3);
		expect((await castleOf(rival.id)).spells).toEqual(left);

		await prisma.clanWarGuard.deleteMany();
		await prisma.clanWarCastle.updateMany({ where: { clanId: rival.id }, data: { life: 1 } });
		await attack();
		expect(await castleOf(rival.id)).toMatchObject({ life: 0, works: [], spells: left });
	});

	it('call the Venerable, who fights beside the guards and lets the morale wait', async () => {
		const { own, rival } = await warOf();
		const { placeId } = await castleOf(rival.id);
		const guard = await createTestDinoz({ userId: rival.leader, placeId, ...strong });
		await call(addCastleGuard, rival.leader, { dinozId: guard.id });
		await prisma.clanWarCastle.updateMany({
			where: { clanId: rival.id },
			data: { spells: ['abomination', 'mercenaries'], morale: 100 }
		});
		const raider = await createTestDinoz({ userId: own.leader, placeId, life: 50 });
		await call(attackClanCastle, own.leader, { dinozId: raider.id, clanId: rival.id });
		expect(await prisma.clanWarAssault.findFirst()).toMatchObject({ won: false, heroic: null, damage: 0 });
		expect(await castleOf(rival.id)).toMatchObject({ spells: ['mercenaries'], morale: 100 });
		expect(await prisma.clanWarDinoz.findFirst({ where: { dinozId: guard.id } })).toMatchObject({
			fallen: false,
			defences: 1
		});
	});
});

describe('guards', () => {
	it('come from the castle and stay there', async () => {
		at(1);
		await prisma.clanWarSeason.create({ data: { startAt: START } });
		const clan = await createClan('Alpha');
		await call(buildClanCastle, clan.leader);
		const { placeId } = await castleOf(clan.id);
		const dinoz = [];
		for (let i = 0; i < 4; i++) dinoz.push(await createTestDinoz({ userId: clan.leader, placeId }));
		const away = await createTestDinoz({ userId: clan.leader, placeId: placeId + 1 });
		await expect(call(addCastleGuard, clan.leader, { dinozId: away.id })).rejects.toThrow('clanWar.elsewhere');
		for (const { id } of dinoz.slice(0, 3)) await call(addCastleGuard, clan.leader, { dinozId: id });
		await expect(assertNotGuardingCastle([dinoz[3].id, dinoz[0].id])).rejects.toThrow('clanWar.guardCannotTravel');
		await expect(assertNotGuardingCastle([dinoz[3].id])).resolves.toBeUndefined();

		await call(orderCastleGuards, clan.leader, { dinozIds: [dinoz[2].id, dinoz[0].id] });
		await prisma.dinoz.update({ where: { id: dinoz[2].id }, data: { life: 40, maxLife: 90 } });
		const guards = (await view(clan.leader, clan.id)).member?.guards;
		expect(guards?.map(guard => guard.dinozId)).toEqual([dinoz[2].id, dinoz[0].id, dinoz[1].id]);
		expect(guards?.[0]).toMatchObject({ life: 40, maxLife: 90 });

		await call(removeCastleGuard, clan.leader, { dinozId: dinoz[0].id });
		await expect(assertNotGuardingCastle([dinoz[0].id])).resolves.toBeUndefined();
	});

	it('are refused from players who joined once the wars had begun', async () => {
		const { own } = await warOf();
		await prisma.clanMember.update({ where: { userId: own.leader }, data: { dateJoin: season.truceEndAt } });
		const { placeId } = await castleOf(own.id);
		const dinoz = await createTestDinoz({ userId: own.leader, placeId });
		await expect(call(addCastleGuard, own.leader, { dinozId: dinoz.id })).rejects.toThrow('clanWar.lateJoin');
	});
});

describe('declaring', () => {
	it('tells the rival and hides where the castles are', async () => {
		const { own, rival } = await warOf(2, 6);
		expect(await prisma.notification.count({ where: { type: NotificationType.CLAN_WAR_DECLARED } })).toBe(6);
		const [mine] = (await view(own.leader, own.id)).wars;
		expect(mine).toMatchObject({ rivalId: rival.id, declared: true, outcome: 'running' });
		expect(mine.siege?.placeId).toBeNull();
		const seenByRival = await view(rival.leader, own.id);
		expect(seenByRival.member).toBeNull();
		expect(seenByRival.castle?.placeId).toBeNull();
		expect(seenByRival.wars[0].siege).toBeUndefined();
	});

	it('is refused twice, during the truce and against a much weaker clan', async () => {
		const { own, rival } = await warOf();
		await expect(call(declareClanWar, own.leader, { clanId: rival.id })).rejects.toThrow('alreadyDeclared');
		await expect(call(declareClanWar, rival.leader, { clanId: own.id })).rejects.toThrow('alreadyAtWar');
		await prisma.clanWar.deleteMany();
		await prisma.clanWarCastle.updateMany({ where: { clanId: own.id }, data: { castleMana: 5_000 } });
		await expect(call(declareClanWar, own.leader, { clanId: rival.id })).rejects.toThrow('rivalTooSmall');
		at(47);
		await expect(call(declareClanWar, rival.leader, { clanId: own.id })).rejects.toThrow('phase');
	});
});

describe('assaults', () => {
	it('is found by a Dinoz standing before the castle, which may then attack it', async () => {
		const { own, rival } = await warOf();
		const { placeId } = await castleOf(rival.id);
		const dinoz = await createTestDinoz({ userId: own.leader, placeId });
		expect((await castlesOf(own.leader, dinoz)).targets).toEqual([{ clanId: rival.id, name: 'Bravo' }]);
		expect((await view(own.leader, own.id)).wars[0].siege?.placeId).toBe(placeId);
		expect((await view(rival.leader, rival.id)).wars[0].siege?.placeId).toBeNull();
	});

	it('takes life off the wall and mana from the rival, without costing the Dinoz anything', async () => {
		const { own, rival } = await warOf();
		const { placeId } = await castleOf(rival.id);
		const leader = await createTestDinoz({ userId: own.leader, placeId, ...strong });
		const follower = await createTestDinoz({ userId: own.leader, placeId, ...strong });
		await prisma.dinoz.update({ where: { id: follower.id }, data: { leaderId: leader.id } });
		await prisma.dinozItems.create({
			data: { dinozId: leader.id, itemId: itemList[Item.BATTERING_RAM].itemId }
		});
		const guard = await createTestDinoz({ userId: rival.leader, placeId, life: 20, maxLife: 100 });
		await call(addCastleGuard, rival.leader, { dinozId: guard.id });
		const before = [await castleOf(own.id), await castleOf(rival.id)];

		const { fightArchiveId } = await call<{ fightArchiveId: string }>(attackClanCastle, own.leader, {
			dinozId: leader.id,
			clanId: rival.id
		});

		// Three strikes: the battering ram's bearer counts twice.
		const castle = await castleOf(rival.id);
		expect(castle.life).toBe(300 - 3 * 6);
		const assault = await prisma.clanWarAssault.findFirstOrThrow();
		expect(assault).toMatchObject({ won: true, damage: 18, attackers: 2, defenders: 1, archiveId: fightArchiveId });
		expect(assault.mana).toBeGreaterThan(0);
		expect((await castleOf(own.id)).castleMana).toBeGreaterThan(before[0].castleMana);
		expect(castle.castleMana).toBeLessThan(before[1].castleMana + 4 * 48);

		const after = await prisma.dinoz.findMany({ orderBy: { id: 'asc' }, where: { id: { gte: leader.id } } });
		expect(after.map(dinoz => dinoz.life)).toEqual([5_000, 5_000, 20]);
		expect(after[0].fight).toBe(true);
		const rows = await prisma.clanWarDinoz.findMany({ orderBy: { dinozId: 'asc' } });
		expect(rows.map(row => [row.side, row.fallen, row.attacks, row.defences])).toEqual([
			['attacker', false, 1, 0],
			['attacker', false, 1, 0],
			['defender', true, 0, 1]
		]);
		const stats = await prisma.userTracking.findMany({
			where: { stat: { in: [StatTracking.GDC_ATK, StatTracking.GDC_DEF] } }
		});
		expect(stats).toHaveLength(2);

		const steps = JSON.parse(
			(await prisma.fightArchive.findUniqueOrThrow({ where: { id: fightArchiveId } })).steps
		) as FightStep[];
		expect(steps.findIndex(step => step.action === 'castle')).toBeLessThan(
			steps.findIndex(step => step.action === 'prepare')
		);
		expect(steps.slice(-3)).toEqual([
			{ action: 'attackCastle', fid: leader.id, damage: 6 },
			{ action: 'attackCastle', fid: leader.id, damage: 6 },
			{ action: 'attackCastle', fid: follower.id, damage: 6 }
		]);

		// It has to rest before the next one.
		await expect(call(attackClanCastle, own.leader, { dinozId: leader.id, clanId: rival.id })).rejects.toThrow(
			'clanWar.resting'
		);
		at(56);
		await call(attackClanCastle, own.leader, { dinozId: leader.id, clanId: rival.id });
		// The guard fell in the first assault: it does not come back, not even at the end of the war.
		const last = () => prisma.clanWarAssault.findFirst({ orderBy: { id: 'desc' } });
		expect(await last()).toMatchObject({ defenders: 0 });
		at(96);
		const lost = (await view(rival.leader, rival.id)).member!;
		expect(lost.fighters).toMatchObject([{ fallen: true, recoversAt: null }]);
		expect(lost.guards).toMatchObject([{ dinozId: guard.id, fallenAgainst: ['Alpha'] }]);
		await call(attackClanCastle, own.leader, { dinozId: leader.id, clanId: rival.id });
		expect(await last()).toMatchObject({ defenders: 0 });
	});

	it('leaves the raider resting for 10 minutes, for every war of its clan', async () => {
		const { own, rival } = await warOf();
		const third = await createClan('Charlie');
		await call(buildClanCastle, third.leader);
		await prisma.user.updateMany({ data: { lastLogin: new Date() } });
		await call(declareClanWar, third.leader, { clanId: own.id });
		const raider = await createTestDinoz({
			userId: own.leader,
			placeId: (await castleOf(rival.id)).placeId,
			...strong
		});
		const attack = async ({ id }: { id: number }) => {
			const { placeId } = await castleOf(id);
			await prisma.dinoz.update({ where: { id: raider.id }, data: { placeId } });
			return call(attackClanCastle, own.leader, { dinozId: raider.id, clanId: id });
		};
		await attack(rival);
		at(49 + 9 / 60);
		await expect(attack(rival)).rejects.toThrow('clanWar.resting');
		await expect(attack(third)).rejects.toThrow('clanWar.resting');
		at(49 + 10 / 60);
		await attack(third);
		expect(await prisma.clanWarAssault.count()).toBe(2);
	});

	it('has no limit of Dinoz nor of levels: one player attacks with groups of 6 and as many defend', async () => {
		const { own, rival } = await warOf();
		const { placeId } = await castleOf(rival.id);
		const guards = [];
		for (let i = 0; i < 20; i++)
			guards.push(await createTestDinoz({ userId: rival.leader, placeId, level: 1, life: 1 }));
		for (const { id } of guards) await call(addCastleGuard, rival.leader, { dinozId: id });
		const member = (await view(rival.leader, rival.id)).member!;
		expect(member.guards.map(guard => guard.dinozId)).toEqual(guards.map(guard => guard.id));

		for (let assault = 0; assault < 3; assault++) {
			const leader = await createTestDinoz({ userId: own.leader, placeId, ...strong, level: 80 });
			for (let i = 0; i < 5; i++) {
				const { id } = await createTestDinoz({ userId: own.leader, placeId, ...strong, level: 80 });
				await prisma.dinoz.update({ where: { id }, data: { leaderId: leader.id } });
			}
			await call(attackClanCastle, own.leader, { dinozId: leader.id, clanId: rival.id });
		}
		const assaults = await prisma.clanWarAssault.findMany({ orderBy: { id: 'asc' } });
		expect(assaults.map(row => [row.attackers, row.defenders, row.won, row.damage])).toEqual([
			[6, 6, true, 36],
			[6, 6, true, 36],
			[6, 6, true, 36]
		]);
		// They come out in the order of the clan; those that have fallen give way to the next ones.
		const defended = await prisma.clanWarDinoz.findMany({ where: { side: 'defender' }, orderBy: { dinozId: 'asc' } });
		expect(defended.map(row => row.dinozId)).toEqual(guards.slice(0, 18).map(guard => guard.id));
		expect((await view(own.leader, own.id)).wars[0].own.dinoz).toBe(18);

		const away = await createTestDinoz({ userId: own.leader, placeId: placeId + 1 });
		await expect(call(attackClanCastle, own.leader, { dinozId: away.id, clanId: rival.id })).rejects.toThrow(
			'clanWar.castleNotHere'
		);
	});

	it('is fought with all the equipment, and what is used is spent on both sides', async () => {
		const { own, rival } = await warOf();
		const { placeId } = await castleOf(rival.id);
		const raider = await createTestDinoz({ userId: own.leader, placeId, ...strong });
		const guard = await createTestDinoz({ userId: rival.leader, placeId, ...strong });
		await call(addCastleGuard, rival.leader, { dinozId: guard.id });
		// Used on half of the turns, whatever happens: a fight this long always spends it.
		const carried = [Item.LITTLE_PEPPER, Item.GOLDEN_NAPODINO, Item.BAMBOO_FRIEND, Item.BATTERING_RAM];
		await prisma.dinozItems.createMany({
			data: [raider, guard].flatMap(({ id }) => carried.map(item => ({ dinozId: id, itemId: itemList[item].itemId })))
		});
		const { fightArchiveId } = await call<{ fightArchiveId: string }>(attackClanCastle, own.leader, {
			dinozId: raider.id,
			clanId: rival.id
		});
		const { steps } = await prisma.fightArchive.findUniqueOrThrow({ where: { id: fightArchiveId } });
		const users = (JSON.parse(steps) as FightStep[]).flatMap(step =>
			step.action === 'itemUse' && step.itemId === Item.LITTLE_PEPPER ? step.fighter.id : []
		);
		expect(users.sort()).toEqual([raider.id, guard.id].sort());
		for (const { id } of [raider, guard]) {
			const left = await prisma.dinozItems.findMany({ where: { dinozId: id } });
			expect(left.map(row => row.itemId).sort()).toEqual(carried.slice(1).sort());
		}
	});

	it('may be led by a guard once withdrawn, unless it has fallen', async () => {
		const { own, rival } = await warOf();
		const [home, away] = [(await castleOf(own.id)).placeId, (await castleOf(rival.id)).placeId];
		const guard = await createTestDinoz({ userId: own.leader, placeId: home, life: 1, name: 'Rexo' });
		await call(addCastleGuard, own.leader, { dinozId: guard.id });
		const foe = await createTestDinoz({ userId: rival.leader, placeId: home, ...strong });
		await call(attackClanCastle, rival.leader, { dinozId: foe.id, clanId: own.id });

		const attack = () => call(attackClanCastle, own.leader, { dinozId: guard.id, clanId: rival.id });
		await prisma.dinoz.update({ where: { id: guard.id }, data: { placeId: away } });
		await expect(attack()).rejects.toThrow('clanWar.guardCannotAttack');
		await call(removeCastleGuard, own.leader, { dinozId: guard.id });
		at(96);
		await expect(attack()).rejects.toThrow('clanWar.fallen');
		const spare = await createTestDinoz({ userId: own.leader, placeId: home });
		await call(addCastleGuard, own.leader, { dinozId: spare.id });
		await call(removeCastleGuard, own.leader, { dinozId: spare.id });
		await prisma.dinoz.update({ where: { id: spare.id }, data: { placeId: away } });
		await call(attackClanCastle, own.leader, { dinozId: spare.id, clanId: rival.id });
		expect(await prisma.clanWarDinoz.findFirst({ where: { dinozId: spare.id } })).toMatchObject({ attacks: 1 });
	});

	it('brings the castle down: the war is won, the others stop and the guards go free', async () => {
		const { own, rival, war } = await warOf();
		const third = await createClan('Charlie');
		await call(buildClanCastle, third.leader);
		await prisma.clanWarCastle.updateMany({ data: { castleMana: 1_000, settledAt: new Date() } });
		const stock = () => prisma.clanIngredient.findMany({ where: { clanId: rival.id }, orderBy: { id: 'asc' } });
		const before = await stock();
		await call(declareClanWar, rival.leader, { clanId: third.id });
		expect(await stock()).not.toEqual(before);
		// The two clans left standing come out of it with a battered wall.
		await prisma.clanWarCastle.updateMany({ where: { clanId: { in: [own.id, third.id] } }, data: { life: 100 } });
		const { placeId } = await castleOf(rival.id);
		const spare = await createTestDinoz({ userId: rival.leader, placeId, life: 1 });
		await call(addCastleGuard, rival.leader, { dinozId: spare.id });
		await prisma.clanWarCastle.updateMany({ where: { clanId: rival.id }, data: { life: 6 } });
		const dinoz = await createTestDinoz({ userId: own.leader, placeId, ...strong });
		await call(attackClanCastle, own.leader, { dinozId: dinoz.id, clanId: rival.id });

		const results = await prisma.clanWar.findMany({ orderBy: { id: 'asc' } });
		expect(results.map(row => row.result)).toEqual(['attacker', 'cancelled']);
		expect(results[1].cost).toEqual(clanWarDeclarationCost(1_000, 1));
		// The war cut short is given back, and the walls that no longer have any are repaired by half.
		expect(await stock()).toEqual(before);
		expect([(await castleOf(own.id)).life, (await castleOf(third.id)).life]).toEqual([200, 200]);
		expect((await view(own.leader, own.id)).wars[0]).toMatchObject({ id: war.id, outcome: 'won' });
		expect((await view(rival.leader, rival.id)).wars.map(row => row.outcome).sort()).toEqual(['cancelled', 'lost']);
		expect(await prisma.clanWarGuard.count()).toBe(0);
		const ruins = await castleOf(rival.id);
		expect(ruins.life).toBe(0);
		// 6 of its 300 life points and the final blow.
		expect(ruins.castleMana).toBeCloseTo(1_000 * (1 - 0.125 * (6 / 300) - 0.05));
		expect(await prisma.notification.count({ where: { type: NotificationType.CLAN_CASTLE_FALLEN } })).toBe(1);

		at(49 + 11);
		const rebuilt = await view(rival.leader, rival.id);
		expect(rebuilt.castle).toMatchObject({ life: 300, rebuildAt: null });
		expect(rebuilt.castle?.placeId).not.toBe(placeId);
		expect(rebuilt.castle?.protectedUntil).not.toBeNull();
		await expect(call(declareClanWar, own.leader, { clanId: rival.id })).rejects.toThrow('rivalProtected');
	});
});

describe('as time goes by', () => {
	it.each([
		[2, 0],
		[3, CLAN_WAR_HOLD_MANA]
	])('a castle that held out %i assaults earns %i mana', async (assaults, reward) => {
		const { rival, war } = await warOf();
		await prisma.clanWarAssault.createMany({
			data: Array.from({ length: assaults }, () => ({
				warId: war.id,
				side: 'attacker' as const,
				archiveId: crypto.randomUUID(),
				won: false,
				leader: 'x',
				attackers: 1,
				defenders: 1,
				damage: 0,
				mana: 0
			}))
		});
		at(49 + 48);
		const before = (await view(rival.leader, rival.id)).castle!;
		await advanceClanWar();
		const after = (await view(rival.leader, rival.id)).castle!;
		expect(after.castleMana + after.savedMana - before.castleMana - before.savedMana).toBe(reward);
		expect((await prisma.clanWar.findFirstOrThrow()).result).toBe('held');
	});

	it('repairs half of the walls once their last war is over, and not before', async () => {
		const { own, rival } = await warOf();
		const third = await createClan('Charlie');
		await call(buildClanCastle, third.leader);
		at(60);
		await prisma.clanWarCastle.updateMany({ data: { castleMana: 1_000, settledAt: new Date() } });
		await call(declareClanWar, rival.leader, { clanId: third.id });
		await prisma.clanWarCastle.updateMany({ data: { life: 100 } });
		const lives = async () => [
			(await castleOf(own.id)).life,
			(await castleOf(rival.id)).life,
			(await castleOf(third.id)).life
		];
		at(49 + 48);
		await advanceClanWar();
		expect(await lives()).toEqual([200, 100, 100]);
		at(60 + 48);
		await advanceClanWar();
		await advanceClanWar();
		expect(await lives()).toEqual([200, 200, 200]);
	});

	it('closes the season with its ranking, frees the guards and announces the next one in time', async () => {
		const { own, rival } = await warOf();
		await prisma.clanWarCastle.updateMany({ where: { clanId: rival.id }, data: { castleMana: 3_000 } });
		at(28 * 24 + 5);
		await advanceClanWar();
		expect((await prisma.clanWarSeason.findFirstOrThrow()).finishedAt).toEqual(season.endAt);
		const final = await view(own.leader, own.id);
		expect(final.season.phase).toBe('finished');
		expect(final.ranking.map(row => [row.rank, row.clanId])).toEqual([
			[1, rival.id],
			[2, own.id]
		]);
		await advanceClanWar();
		expect(await prisma.clanWarSeason.count()).toBe(1);
		vi.setSystemTime(new Date('2027-06-20T00:00:00Z'));
		await advanceClanWar();
		await advanceClanWar();
		const next = await prisma.clanWarSeason.findFirstOrThrow({ orderBy: { id: 'desc' } });
		expect(next.startAt.toISOString()).toBe('2027-07-01T20:00:00.000Z');
		expect((await view(own.leader, own.id)).castle).toBeNull();
	});
});
