import { nextClanCastleWork } from '@dinorpg/core/models/clan/clanCastleWorks.js';
import {
	CLAN_WAR_START_MANA,
	clanCastleCost,
	clanCastleHasteCost,
	clanWarDay,
	clanWarDeclarationCost,
	clanWarOffering,
	clanWarSeasonDates
} from '@dinorpg/core/models/clan/clanWar.js';
import type { ClanWarView } from '@dinorpg/core/models/clan/clanWarView.js';
import { ClanMemberRight } from '@dinorpg/core/models/enums/ClanMemberRight.js';
import { ItemType } from '@dinorpg/core/models/enums/ItemType.js';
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
	bringClanWarOffering,
	buildClanCastle,
	castClanSpell,
	createClanWarSeason,
	declareClanWar,
	getClanWar,
	hastenClanCastle,
	orderCastleGuards,
	removeCastleGuard,
	startClanCastleWork
} from '../../src/Clan/Service/clanWar.service.js';
import { OTHER_TRANSACTION_SLOTS } from '../../src/config/database.js';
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

/** Two clans with their castles, at war since just after the truce: both may attack already. */
async function warOf(players = 1, rivalPlayers = players) {
	at(1);
	await prisma.clanWarSeason.create({ data: { startAt: START } });
	const own = await createClan('Alpha', players);
	const rival = await createClan('Bravo', rivalPlayers);
	for (const clan of [own, rival]) await call(buildClanCastle, clan.leader);
	at(48.5);
	await prisma.user.updateMany({ data: { lastLogin: new Date() } });
	await call(declareClanWar, own.leader, { clanId: rival.id });
	at(49);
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
		expect(war.castle).toMatchObject({ life: 300, mana: CLAN_WAR_START_MANA, honor: 100 });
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

	/** A castle in ruins since the clans may fight, and what its clan keeps in the treasure. */
	async function ruinsOf(members = 2) {
		at(1);
		await prisma.clanWarSeason.create({ data: { startAt: START } });
		const clan = await createClan('Alpha', members);
		await call(buildClanCastle, clan.leader);
		at(49);
		const { placeId } = await castleOf(clan.id);
		await prisma.clanWarCastle.updateMany({ data: { life: 0, ruinedAt: new Date(), settledAt: new Date() } });
		const { castle, member } = await view(clan.leader, clan.id);
		expect(castle).toMatchObject({ life: 0, inRuins: true, rebuildAt: null, placeId: null });
		return { clan, placeId, mana: castle!.mana, treasure: member!.treasure };
	}

	it('stays in ruins until the clan pays for it again, and stands elsewhere 10 hours later', async () => {
		const { clan, placeId, mana, treasure } = await ruinsOf();
		await expect(call(hastenClanCastle, clan.leader)).rejects.toThrow('clanWar.notRebuilding');
		await expect(call(startClanCastleWork, clan.leader, { work: 'walls' })).rejects.toThrow('clanWar.inRuins');
		// Nobody pays for two days: it makes no mana, and each day costs 10 honor.
		at(49 + 47);
		await advanceClanWar();
		expect((await view(clan.leader, clan.id)).castle).toMatchObject({ life: 0, mana, honor: 90, inRuins: true });
		at(49 + 48);
		await expect(call(buildClanCastle, clan.users[1])).rejects.toThrow('clanWar.noRight');
		const paid = await call(buildClanCastle, clan.leader);
		const rebuildAt = new Date(START.getTime() + (49 + 58) * HOUR).toISOString();
		expect(paid.castle).toMatchObject({ life: 0, mana, honor: 80, inRuins: true, rebuildAt });
		for (const { ingredientId, quantity } of clanCastleCost(2)) {
			expect(paid.member?.treasure[ingredientId]).toBe(treasure[ingredientId] - quantity);
		}
		await expect(call(buildClanCastle, clan.leader)).rejects.toThrow('clanWar.rebuilding');

		at(49 + 58);
		await advanceClanWar();
		const { castle } = await view(clan.leader, clan.id);
		expect(castle).toMatchObject({ life: 300, mana, honor: 80, inRuins: false, rebuildAt: null });
		expect(castle?.placeId).not.toBe(placeId);
		await expect(call(buildClanCastle, clan.leader)).rejects.toThrow('clanWar.alreadyBuilt');
	});

	it('cannot be rebuilt without the ingredients', async () => {
		const { clan } = await ruinsOf();
		await prisma.clanIngredient.updateMany({ data: { quantity: 0 } });
		await expect(call(buildClanCastle, clan.leader)).rejects.toThrow('clanWar.notEnoughIngredients');
		expect(await castleOf(clan.id)).toMatchObject({ rebuildAt: null });
	});

	it('rises sooner with each gift of ingredients once it is paid for', async () => {
		const { clan, placeId } = await ruinsOf();
		await call(buildClanCastle, clan.leader);
		await expect(call(hastenClanCastle, clan.users[1])).rejects.toThrow('clanWar.noRight');
		at(49.5);
		const before = (await view(clan.leader, clan.id)).member!.treasure;
		let war!: ClanWarView;
		for (let gift = 1; gift <= 9; gift++) war = await call(hastenClanCastle, clan.leader);
		expect(war.castle).toMatchObject({ life: 0, rebuildAt: new Date(START.getTime() + 50 * HOUR).toISOString() });
		for (const { ingredientId, quantity } of clanCastleHasteCost(2)) {
			expect(war.member?.treasure[ingredientId]).toBe(before[ingredientId] - 9 * quantity);
		}
		// Less than an hour was left: it stands again at once, elsewhere and protected.
		war = await call(hastenClanCastle, clan.leader);
		expect(war.castle).toMatchObject({
			life: 300,
			inRuins: false,
			rebuildAt: null,
			protectedUntil: new Date(START.getTime() + 73.5 * HOUR).toISOString()
		});
		expect(war.castle?.placeId).not.toBe(placeId);
		await expect(call(hastenClanCastle, clan.leader)).rejects.toThrow('clanWar.notRebuilding');
	});
});

describe('offering to the King', () => {
	it('is worth 10 honor, once a day, and is paid from the treasure', async () => {
		at(1);
		await prisma.clanWarSeason.create({ data: { startAt: START } });
		const clan = await createClan('Alpha', 2);
		await call(buildClanCastle, clan.leader);
		await expect(call(bringClanWarOffering, clan.users[1])).rejects.toThrow('clanWar.noRight');
		const before = (await view(clan.leader, clan.id)).member!;
		// He asks for nothing during the truce, but takes what he is given.
		expect(before.offering).toMatchObject({ honor: 10, done: false, toll: 0 });
		const war = await call(bringClanWarOffering, clan.leader);
		expect(war.castle).toMatchObject({ mana: CLAN_WAR_START_MANA, honor: 110 });
		expect(war.member?.offering.done).toBe(true);
		for (const { ingredientId, quantity } of clanWarOffering(clanWarDay(new Date()), 2)) {
			expect(war.member?.treasure[ingredientId]).toBe(before.treasure[ingredientId] - quantity);
		}
		await expect(call(bringClanWarOffering, clan.leader)).rejects.toThrow('clanWar.offeringDone');
		at(4);
		expect((await call(bringClanWarOffering, clan.leader)).castle?.honor).toBe(120);

		await prisma.clanWarCastle.updateMany({ data: { ruinedAt: new Date(START.getTime() + 29 * HOUR), honor: 200 } });
		at(30);
		await expect(call(bringClanWarOffering, clan.leader)).rejects.toThrow('clanWar.inRuins');
		await prisma.clanWarCastle.updateMany({ data: { ruinedAt: null } });
		expect((await call(bringClanWarOffering, clan.leader)).castle?.honor).toBe(200);
	});

	it('costs mana the nights it does not come, and more each night', async () => {
		const { own } = await warOf();
		const seen = async () => {
			const { castle, member } = await view(own.leader, own.id);
			return [castle!.mana, member!.offering.toll];
		};
		at(50);
		await prisma.clanWarCastle.updateMany({ data: { castleMana: 1_000, settledAt: new Date() } });
		expect(await seen()).toEqual([1_000, 0.01]);
		at(52.5);
		expect(await seen()).toEqual([Math.floor(1_060 * 0.99 + 15), 0.02]);
		await call(bringClanWarOffering, own.leader);
		expect((await seen())[1]).toBe(0);
		at(76.5);
		expect(await seen()).toEqual([Math.floor(1_060 * 0.99 + 24 * 30 + 15), 0.01]);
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
			data: { works, maxLife: 350, life: 17, work: 'builder', workReadyAt: new Date(START.getTime() + 500 * HOUR) }
		});
		const raider = await createTestDinoz({ userId: own.leader, placeId, ...strong });
		const attack = () =>
			call<{ fightArchiveId: string }>(attackClanCastle, own.leader, { dinozId: raider.id, clanId: rival.id });

		const { fightArchiveId } = await attack();
		const archive = await prisma.fightArchive.findUniqueOrThrow({ where: { id: fightArchiveId } });
		const steps = JSON.parse(archive.steps) as FightStep[];
		expect(steps.find(step => step.action === 'castle')).toMatchObject({ armor: 2, ground: 3, repair: 1, cage: true });
		expect(steps.at(-1)).toEqual({ action: 'attackCastle', fid: raider.id, damage: 8 });
		const [monster] = (JSON.parse(archive.fighters) as { attacker: boolean; display: string }[]).filter(
			fighter => !fighter.attacker
		);
		expect(monster.display).toBe('goupi');
		expect(await prisma.clanWarAssault.findFirst()).toMatchObject({ defenders: 0, damage: 8 });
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
		await call(buildClanCastle, rival.leader);
		at(72);
		await advanceClanWar();
		expect(await castleOf(rival.id)).toMatchObject({ life: 300, ruinedAt: null, rebuildAt: null });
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
		expect(await prisma.clanWarAssault.findFirst()).toMatchObject({ heroic: 'repairs', damage: 10 });
		expect(await castleOf(rival.id)).toMatchObject({ life: 120, morale: 0 });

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
		expect(await prisma.clanWarAssault.findFirst()).toMatchObject({ heroic: null, damage: 10 });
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

	it('is refused twice, during the truce and on a clan with much more honor', async () => {
		const { own, rival } = await warOf();
		await expect(call(declareClanWar, own.leader, { clanId: rival.id })).rejects.toThrow('alreadyDeclared');
		await expect(call(declareClanWar, rival.leader, { clanId: own.id })).rejects.toThrow('alreadyAtWar');
		await prisma.clanWar.deleteMany();
		const { honor } = await castleOf(own.id);
		await prisma.clanWarCastle.updateMany({ where: { clanId: rival.id }, data: { honor: honor + 21 } });
		await expect(call(declareClanWar, own.leader, { clanId: rival.id })).rejects.toThrow('rivalHonor');
		at(47);
		await expect(call(declareClanWar, rival.leader, { clanId: own.id })).rejects.toThrow('phase');
	});

	it('is paid for by the mana of the clan that declares, and lasts 40 hours', async () => {
		const { own, rival, war } = await warOf();
		expect(war.endAt.getTime() - war.startAt.getTime()).toBe(40 * HOUR);
		await prisma.clanWar.deleteMany();
		await prisma.clanWarCastle.updateMany({ where: { clanId: own.id }, data: { castleMana: 8_000 } });
		const { castleMana } = await castleOf(own.id);
		const seen = await view(own.leader, own.id);
		const cost = seen.member!.declarationCost;
		expect(cost).toEqual(clanWarDeclarationCost(castleMana + 15, 1));
		const after = await call(declareClanWar, own.leader, { clanId: rival.id });
		for (const { ingredientId, quantity } of cost) {
			expect(after.member?.treasure[ingredientId]).toBe(seen.member!.treasure[ingredientId] - quantity);
		}
	});

	it('is allowed three times a day, besides those a third clan cut short', async () => {
		const { own, rival, war } = await warOf();
		const end = (ids: number[], result: string) =>
			prisma.clanWar.updateMany({ where: { id: { in: ids } }, data: { finishedAt: new Date(), result } });
		await end([war.id], 'held');
		const third = await createClan('Charlie');
		await call(buildClanCastle, third.leader);
		const declare = (clanId: number) => call(declareClanWar, own.leader, { clanId });
		const last = async () => (await prisma.clanWar.findFirstOrThrow({ orderBy: { id: 'desc' } })).id;
		await declare(third.id);
		const cut = await last();
		await end([cut], 'cancelled');
		await declare(third.id);
		await end([await last()], 'held');
		await declare(rival.id);
		await end([await last()], 'held');
		await expect(declare(third.id)).rejects.toThrow('tooManyToday');
		// Midnight.
		at(52);
		await declare(third.id);
	});
});

describe('honor', () => {
	/** Three clans with a castle, each with 1,000 mana less than the one before. */
	async function ranked() {
		at(1);
		await prisma.clanWarSeason.create({ data: { startAt: START } });
		const clans = [await createClan('Alpha'), await createClan('Bravo'), await createClan('Charlie')];
		for (const clan of clans) await call(buildClanCastle, clan.leader);
		at(49);
		await prisma.user.updateMany({ data: { lastLogin: new Date() } });
		for (const [index, { id }] of clans.entries()) {
			await prisma.clanWarCastle.updateMany({
				where: { clanId: id },
				data: { castleMana: 3_000 - 1_000 * index, settledAt: new Date() }
			});
		}
		const honorOf = async ({ id }: { id: number }) => (await castleOf(id)).honor;
		const priceOf = async (own: (typeof clans)[number], rival: (typeof clans)[number]) =>
			(await view(own.leader, own.id)).ranking.find(row => row.clanId === rival.id)?.declaration?.honor;
		return { clans, honorOf, priceOf };
	}

	it('is spent going for a clan below and won beating one above', async () => {
		const { clans, honorOf, priceOf } = await ranked();
		const [first, second, last] = clans;
		expect(await priceOf(first, last)).toEqual({ cost: 2, prize: 0 });
		expect(await priceOf(last, first)).toEqual({ cost: 0, prize: 2 });
		await call(declareClanWar, first.leader, { clanId: second.id });
		expect(await honorOf(first)).toBe(99);
		await call(declareClanWar, last.leader, { clanId: first.id });
		expect(await honorOf(last)).toBe(100);

		at(49.5);
		const { placeId } = await castleOf(first.id);
		await prisma.clanWarCastle.updateMany({ where: { clanId: first.id }, data: { life: 6 } });
		const raider = await createTestDinoz({ userId: last.leader, placeId, ...strong });
		await call(attackClanCastle, last.leader, { dinozId: raider.id, clanId: first.id });
		expect(await honorOf(last)).toBe(102);
		// Its own war was cut short with the fall: what it cost comes back.
		expect(await honorOf(first)).toBe(100);
		expect(await honorOf(second)).toBe(100);
	});

	it('is also spent going for the same clan again within four days', async () => {
		const { clans, honorOf, priceOf } = await ranked();
		const [first, second] = clans;
		await call(declareClanWar, second.leader, { clanId: first.id });
		at(49 + 40);
		await advanceClanWar();
		expect(await priceOf(second, first)).toEqual({ cost: 10, prize: 1 });
		// The other clan has not declared anything on it.
		expect(await priceOf(first, second)).toEqual({ cost: 1, prize: 0 });
		await call(declareClanWar, second.leader, { clanId: first.id });
		expect(await honorOf(second)).toBe(90);
		at(49 + 80);
		await advanceClanWar();
		at(49 + 80 + 96);
		expect(await priceOf(second, first)).toEqual({ cost: 0, prize: 1 });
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

	it('waits for 10 minutes after the declaration, whichever clan makes it', async () => {
		const { own, rival } = await warOf();
		await prisma.clanWar.updateMany({ data: { startAt: new Date() } });
		const raiders = [];
		for (const [clan, other] of [
			[own, rival],
			[rival, own]
		]) {
			const { placeId } = await castleOf(other.id);
			const raider = await createTestDinoz({ userId: clan.leader, placeId, ...strong });
			raiders.push({ clan, other, raider });
		}
		at(49.15);
		const opensAt = new Date(START.getTime() + 49 * HOUR + 10 * 60_000).toISOString();
		for (const { clan, other, raider } of raiders) {
			expect((await view(clan.leader, clan.id)).wars[0].opensAt).toBe(opensAt);
			expect((await castlesOf(clan.leader, raider)).targets).toEqual([]);
			const attack = call(attackClanCastle, clan.leader, { dinozId: raider.id, clanId: other.id });
			await expect(attack).rejects.toThrow('clanWar.tooSoon');
		}
		at(49 + 10 / 60);
		for (const { clan, other, raider } of raiders) {
			expect((await view(clan.leader, clan.id)).wars[0].opensAt).toBeNull();
			expect((await castlesOf(clan.leader, raider)).targets).toMatchObject([{ clanId: other.id }]);
			await call(attackClanCastle, clan.leader, { dinozId: raider.id, clanId: other.id });
		}
	});

	it('takes life off the wall and brings mana out of it, without costing the Dinoz anything', async () => {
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
		const manaNow = async () => [
			(await view(own.leader, own.id)).castle!.mana,
			(await view(rival.leader, rival.id)).castle!.mana
		];
		const before = await manaNow();

		const { fightArchiveId } = await call<{ fightArchiveId: string }>(attackClanCastle, own.leader, {
			dinozId: leader.id,
			clanId: rival.id
		});

		// Three strikes: the battering ram's bearer counts twice.
		const castle = await castleOf(rival.id);
		expect(castle.life).toBe(300 - 3 * 10);
		const assault = await prisma.clanWarAssault.findFirstOrThrow();
		expect(assault).toMatchObject({ won: true, damage: 30, attackers: 2, defenders: 1, archiveId: fightArchiveId });
		expect(assault).toMatchObject({ leader: leader.name, userId: own.leader });
		expect(assault.mana).toBeCloseTo((castle.castleMana * 0.05 * 30) / 300);
		// It is only at stake: nobody wins or loses it while the castle stands.
		expect(await manaNow()).toEqual(before);
		expect((await view(own.leader, own.id)).wars[0].own).toMatchObject({ damage: 30, mana: Math.floor(assault.mana) });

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
			{ action: 'attackCastle', fid: leader.id, damage: 10 },
			{ action: 'attackCastle', fid: leader.id, damage: 10 },
			{ action: 'attackCastle', fid: follower.id, damage: 10 }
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
		at(88);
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
		await prisma.clanWar.updateMany({ data: { startAt: new Date(Date.now() - HOUR) } });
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
			[6, 6, true, 60],
			[6, 6, true, 60],
			[6, 6, true, 60]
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

	it('takes from each bag only the consumables that were used, among every object of the game', async () => {
		const { own, rival } = await warOf();
		const { placeId } = await castleOf(rival.id);
		const equipment = Object.values(itemList).filter(item => item.canBeEquipped);
		const sides: number[][] = [];
		for (const userId of [own.leader, rival.leader]) {
			const ids: number[] = [];
			for (let i = 0; i < 6; i++) ids.push((await createTestDinoz({ userId, placeId, ...strong })).id);
			sides.push(ids);
		}
		const [[leader, ...followers], guards] = sides;
		await prisma.dinoz.updateMany({ where: { id: { in: followers } }, data: { leaderId: leader } });
		for (const dinozId of guards) await call(addCastleGuard, rival.leader, { dinozId });
		const bags = sides.flatMap(ids => equipment.map(({ itemId }, i) => ({ dinozId: ids[i % 6], itemId })));
		await prisma.dinozItems.createMany({ data: bags });

		const { fightArchiveId } = await call<{ fightArchiveId: string }>(attackClanCastle, own.leader, {
			dinozId: leader,
			clanId: rival.id
		});
		const { steps } = await prisma.fightArchive.findUniqueOrThrow({ where: { id: fightArchiveId } });
		const used = (JSON.parse(steps) as FightStep[]).flatMap(step => {
			if (step.action === 'itemUse') return { dinozId: step.fighter.id, itemId: step.itemId };
			if (step.action !== 'loseCostume') return [];
			const worn = [Item.VEGETOX_COSTUME, Item.GOBLIN_COSTUME].find(item =>
				bags.some(({ dinozId, itemId }) => dinozId === step.fid && itemId === item)
			);
			return worn === undefined ? [] : { dinozId: step.fid, itemId: worn };
		});
		const wasUsed = (bag: (typeof bags)[number]) =>
			used.some(({ dinozId, itemId }) => dinozId === bag.dinozId && itemId === bag.itemId);
		const isConsumable = (item: Item) => itemList[item].itemType === ItemType.CLASSIC;

		for (const ids of sides)
			expect(
				used.filter(({ dinozId, itemId }) => ids.includes(dinozId) && isConsumable(itemId)).length
			).toBeGreaterThan(5);
		const row = ({ dinozId, itemId }: (typeof bags)[number]) => `${dinozId} ${Item[itemId]}`;
		const left = await prisma.dinozItems.findMany({ select: { dinozId: true, itemId: true } });
		expect(left.map(({ dinozId, itemId }) => row({ dinozId: dinozId!, itemId })).sort()).toEqual(
			bags
				.filter(bag => !wasUsed(bag) || !isConsumable(bag.itemId))
				// The scale is never lost: it stays, without its charge.
				.map(bag => row(bag.itemId === Item.SCALE && wasUsed(bag) ? { ...bag, itemId: Item.SCALE_DISCHARGED } : bag))
				.sort()
		);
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
		at(88);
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
		expect(ruins).toMatchObject({ life: 0, ruinedAt: new Date(), rebuildAt: null });
		// It loses 5 % of its mana; the winner gets it, besides what came out of the 6 life points left.
		expect(ruins.castleMana).toBeCloseTo(950);
		expect((await castleOf(own.id)).castleMana).toBeCloseTo(1_000 + 50 + (1_000 * 0.05 * 6) / 300);
		expect((await castleOf(third.id)).castleMana).toBeCloseTo(1_000);
		expect(await prisma.notification.count({ where: { type: NotificationType.CLAN_CASTLE_FALLEN } })).toBe(1);

		// It does not rise by itself, and nobody can declare war on it while in ruins.
		at(49 + 11);
		await expect(call(declareClanWar, own.leader, { clanId: rival.id })).rejects.toThrow('rivalCastle');
		await call(buildClanCastle, rival.leader);
		at(49 + 22);
		const rebuilt = await view(rival.leader, rival.id);
		expect(rebuilt.castle).toMatchObject({ life: 300, inRuins: false, rebuildAt: null });
		expect(rebuilt.castle?.placeId).not.toBe(placeId);
		expect(rebuilt.castle?.protectedUntil).not.toBeNull();
		await expect(call(declareClanWar, own.leader, { clanId: rival.id })).rejects.toThrow('rivalProtected');
	});
});

describe('a castle that falls', () => {
	it('is shared among all those that besieged it, by the damage they did', async () => {
		const { own, rival } = await warOf();
		const third = await createClan('Charlie');
		await call(buildClanCastle, third.leader);
		await call(declareClanWar, rival.leader, { clanId: third.id });
		at(50);
		await prisma.clanWarCastle.updateMany({ data: { castleMana: 3_000, settledAt: new Date() } });
		const { placeId } = await castleOf(rival.id);
		const attack = async (clan: { leader: string }, dinozId?: number) => {
			const id = dinozId ?? (await createTestDinoz({ userId: clan.leader, placeId, ...strong })).id;
			await call(attackClanCastle, clan.leader, { dinozId: id, clanId: rival.id });
		};
		await attack(third);
		for (let i = 0; i < 2; i++) await attack(own);
		expect((await castleOf(third.id)).castleMana).toBe(3_000);
		await prisma.clanWarCastle.updateMany({ where: { clanId: rival.id }, data: { life: 10 } });
		await attack(own);

		// Each blow of 10 brings 5 out of the wall, and the castle loses 150: a quarter for the third clan.
		const won = { own: 3 * 5 + 150 * 0.75, third: 5 + 150 * 0.25 };
		expect((await castleOf(own.id)).castleMana).toBeCloseTo(3_000 + won.own);
		expect((await castleOf(third.id)).castleMana).toBeCloseTo(3_000 + won.third);
		expect((await castleOf(rival.id)).castleMana).toBeCloseTo(2_850);
		expect((await view(own.leader, own.id)).wars[0]).toMatchObject({
			outcome: 'won',
			own: { damage: 30, mana: Math.floor(won.own) },
			rival: { mana: 0 }
		});
		expect((await view(third.leader, third.id)).wars[0]).toMatchObject({
			outcome: 'won',
			own: { damage: 10, mana: Math.floor(won.third) }
		});
	});

	it('may be besieged by two clans at once, and both win the war if both did it some harm', async () => {
		const { own, rival } = await warOf();
		const [third, fourth] = [await createClan('Charlie'), await createClan('Delta')];
		for (const clan of [third, fourth]) await call(buildClanCastle, clan.leader);
		await prisma.clanWarCastle.updateMany({ where: { clanId: rival.id }, data: { castleMana: 9_000 } });
		const honorOf = async ({ id }: { id: number }) => (await castleOf(id)).honor;
		const offer = async ({ leader, id }: { leader: string; id: number }) =>
			(await view(leader, id)).ranking.find(row => row.clanId === rival.id)?.declaration;

		const places = (await view(third.leader, third.id)).ranking.findIndex(row => row.clanId === third.id);
		expect(await offer(third)).toEqual({ honor: { cost: 5, prize: places }, blocked: null });
		await call(declareClanWar, third.leader, { clanId: rival.id });
		expect(await honorOf(third)).toBe(95);
		expect((await offer(fourth))?.blocked).toBe('rivalBusy');
		await expect(call(declareClanWar, fourth.leader, { clanId: rival.id })).rejects.toThrow('rivalBusy');

		at(50);
		const { placeId } = await castleOf(rival.id);
		const attack = async (clan: { leader: string }) => {
			const { id } = await createTestDinoz({ userId: clan.leader, placeId, ...strong });
			await call(attackClanCastle, clan.leader, { dinozId: id, clanId: rival.id });
		};
		const stock = () => prisma.clanIngredient.findMany({ where: { clanId: third.id }, orderBy: { id: 'asc' } });
		const paid = await stock();
		await attack(third);
		await prisma.clanWarCastle.updateMany({ where: { clanId: rival.id }, data: { life: 10 } });
		await attack(own);
		for (const clan of [own, third]) {
			expect((await view(clan.leader, clan.id)).wars[0]).toMatchObject({ outcome: 'won', own: { damage: 10 } });
		}
		expect((await view(rival.leader, rival.id)).wars.map(row => row.outcome)).toEqual(['lost', 'lost']);
		// It took its share, so the war it paid for is not given back; going for a clan above is worth its honor.
		expect(await stock()).toEqual(paid);
		expect(await honorOf(third)).toBe(95 + places);
	});

	it('gives a second besieger everything back when it had not touched the wall yet', async () => {
		const { own, rival } = await warOf();
		const third = await createClan('Charlie');
		await call(buildClanCastle, third.leader);
		const stock = () => prisma.clanIngredient.findMany({ where: { clanId: third.id }, orderBy: { id: 'asc' } });
		const before = await stock();
		await call(declareClanWar, third.leader, { clanId: rival.id });
		expect(await stock()).not.toEqual(before);
		await prisma.clanWarCastle.updateMany({ where: { clanId: rival.id }, data: { life: 10 } });
		const { placeId } = await castleOf(rival.id);
		const raider = await createTestDinoz({ userId: own.leader, placeId, ...strong });
		await call(attackClanCastle, own.leader, { dinozId: raider.id, clanId: rival.id });
		expect((await view(third.leader, third.id)).wars[0]).toMatchObject({ outcome: 'cancelled', own: { mana: 0 } });
		expect(await stock()).toEqual(before);
		expect((await castleOf(third.id)).honor).toBe(100);
	});
});

describe('as time goes by', () => {
	it('a war that ends with both castles standing takes nothing from anybody', async () => {
		const { own, rival } = await warOf();
		const { placeId } = await castleOf(rival.id);
		await prisma.clanWarCastle.updateMany({ data: { castleMana: 9_000, settledAt: new Date() } });
		const raider = await createTestDinoz({ userId: own.leader, placeId, ...strong });
		await call(attackClanCastle, own.leader, { dinozId: raider.id, clanId: rival.id });
		expect((await view(own.leader, own.id)).wars[0].own.mana).toBe(15);
		at(48.5 + 40);
		await advanceClanWar();
		expect((await prisma.clanWar.findFirstOrThrow()).result).toBe('held');
		const [war] = (await view(own.leader, own.id)).wars;
		expect(war).toMatchObject({ outcome: 'held', own: { damage: 10, mana: 0 } });
		expect((await castleOf(own.id)).castleMana).toBeCloseTo((await castleOf(rival.id)).castleMana);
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
		at(48.5 + 40);
		await advanceClanWar();
		expect(await lives()).toEqual([200, 100, 100]);
		at(60 + 40);
		await advanceClanWar();
		await advanceClanWar();
		expect(await lives()).toEqual([200, 200, 200]);
	});

	it('closes the season with its ranking, frees the guards and announces the next one in time', async () => {
		const { own, rival } = await warOf();
		await prisma.clanWarCastle.updateMany({ where: { clanId: rival.id }, data: { castleMana: 3_000 } });
		at(28 * 24 + 5);
		// It is over for everyone, but only the clock closes it: a player's action would have to pay all the prizes.
		await expect(call(bringClanWarOffering, own.leader)).rejects.toThrow('clanWar.closed');
		await expect(call(declareClanWar, own.leader, { clanId: rival.id })).rejects.toThrow('clanWar.declaration');
		expect((await prisma.clanWarSeason.findFirstOrThrow()).finishedAt).toBeNull();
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

it('keeps its own queue: the rest of the game goes on while many wait to change the war', async () => {
	at(1);
	await prisma.clanWarSeason.create({ data: { startAt: START } });
	const clan = await createClan('Alpha');
	await call(buildClanCastle, clan.leader);
	const { placeId } = await castleOf(clan.id);
	const guards = [];
	for (let i = 0; i < OTHER_TRANSACTION_SLOTS + 2; i++) {
		guards.push(await createTestDinoz({ userId: clan.leader, placeId, ...strong }));
	}

	let release!: () => void;
	const held = new Promise<void>(resolve => (release = resolve));
	const change = prisma.$transaction(
		async tx => {
			await tx.$queryRaw`SELECT "id" FROM "ClanWarSeason" FOR UPDATE`;
			await held;
		},
		{ timeout: 20_000 }
	);
	const waiting = guards.map(guard => call(addCastleGuard, clan.leader, { dinozId: guard.id }));
	try {
		expect(await prisma.$transaction(tx => tx.user.count())).toBe(1);
		expect(await prisma.clanWarGuard.count()).toBe(0);
	} finally {
		release();
	}
	await change;
	await Promise.all(waiting);
	expect(await prisma.clanWarGuard.count()).toBe(guards.length);
});
