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
	clanWarDinozActions,
	convertClanWarRecipe,
	createClanWarSeason,
	declareClanWar,
	getClanWar,
	orderCastleGuards,
	removeCastleGuard
} from '../../src/Clan/Service/clanWar.service.js';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

const HOUR = 60 * 60 * 1000;
const START = new Date('2027-03-01T20:00:00Z');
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
	for (const clan of [own, rival]) await createTestDinoz({ userId: clan.leader, level: 20 });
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

describe('guards', () => {
	it('come from the castle, at most 3 per player, and stay there', async () => {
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
		await expect(call(addCastleGuard, clan.leader, { dinozId: dinoz[3].id })).rejects.toThrow('clanWar.playerLimit');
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
	it('tells the rival, gives both the same quota and hides where the castles are', async () => {
		const { own, rival, war } = await warOf(2, 6);
		expect(war.quota).toBe(9);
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
		expect((await clanWarDinozActions(own.leader, dinoz)).targets).toEqual([{ clanId: rival.id, name: 'Bravo' }]);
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

		// Its only assault is spent; the next one comes 6 hours after the war began.
		await expect(call(attackClanCastle, own.leader, { dinozId: leader.id, clanId: rival.id })).rejects.toThrow(
			'clanWar.noAssault'
		);
		at(56);
		await call(attackClanCastle, own.leader, { dinozId: leader.id, clanId: rival.id });
		// The guard fell in the first assault: nobody is left to defend until it has rested for 12 hours.
		const last = () => prisma.clanWarAssault.findFirst({ orderBy: { id: 'desc' } });
		expect(await last()).toMatchObject({ defenders: 0 });
		const resting = (await view(rival.leader, rival.id)).member?.fighters;
		expect(resting).toMatchObject([{ fallen: true, recoversAt: new Date(START.getTime() + 61 * HOUR).toISOString() }]);
		at(62);
		expect((await view(rival.leader, rival.id)).member?.fighters).toMatchObject([{ fallen: false, recoversAt: null }]);
		await call(attackClanCastle, own.leader, { dinozId: leader.id, clanId: rival.id });
		expect(await last()).toMatchObject({ defenders: 1 });
	});

	it('keeps the attack fair: group strength, Dinoz per player and quota', async () => {
		const { own, rival, war } = await warOf();
		const { placeId } = await castleOf(rival.id);
		const attack = (dinozId: number) => call(attackClanCastle, own.leader, { dinozId, clanId: rival.id });
		expect(war.attackerLimit).toBe(78);
		const giants = [];
		for (let i = 0; i < 4; i++)
			giants.push(await createTestDinoz({ userId: own.leader, placeId, ...strong, level: 40 }));
		await prisma.dinoz.update({ where: { id: giants[1].id }, data: { leaderId: giants[0].id } });
		await expect(attack(giants[0].id)).rejects.toThrow('clanWar.groupTooStrong');
		await prisma.dinoz.update({ where: { id: giants[1].id }, data: { leaderId: null } });
		for (const giant of giants.slice(0, 3)) await attack(giant.id);
		await expect(attack(giants[3].id)).rejects.toThrow('clanWar.playerLimit');
		await prisma.clanWarDinoz.updateMany({ data: { userId: rival.leader } });
		await prisma.clanWar.update({ where: { id: war.id }, data: { quota: 3 } });
		await expect(attack(giants[3].id)).rejects.toThrow('clanWar.quota');
		const away = await createTestDinoz({ userId: own.leader, placeId: placeId + 1 });
		await expect(attack(away.id)).rejects.toThrow('clanWar.castleNotHere');
	});

	it('gives the guards places of their own, however many attack', async () => {
		const { own, rival, war } = await warOf(3);
		const { placeId } = await castleOf(rival.id);
		const home = (await castleOf(own.id)).placeId;
		const guard = await createTestDinoz({ userId: own.users[0], placeId: home });
		await call(addCastleGuard, own.users[0], { dinozId: guard.id });
		const attack = (userId: string, dinozId: number) => call(attackClanCastle, userId, { dinozId, clanId: rival.id });
		const raider = (userId: string) => createTestDinoz({ userId, placeId, level: 5 });
		await prisma.clanWar.update({ where: { id: war.id }, data: { quota: 6 } });
		for (const userId of [own.users[1], own.users[1], own.users[1], own.users[2], own.users[2], own.users[2]])
			await attack(userId, (await raider(userId)).id);
		await expect(attack(own.users[0], (await raider(own.users[0])).id)).rejects.toThrow('clanWar.quota');

		const foe = await createTestDinoz({ userId: rival.leader, placeId: home });
		await call(attackClanCastle, rival.leader, { dinozId: foe.id, clanId: own.id });
		expect(await prisma.clanWarAssault.findFirst({ where: { side: 'defender' } })).toMatchObject({ defenders: 1 });

		// It took no raider's place, and still needs one to attack.
		expect((await view(own.leader, own.id)).wars[0].own.dinoz).toBe(6);
		await call(removeCastleGuard, own.users[0], { dinozId: guard.id });
		await prisma.clanWarDinoz.updateMany({ where: { dinozId: guard.id }, data: { fallen: false, recoversAt: null } });
		await prisma.dinoz.update({ where: { id: guard.id }, data: { placeId } });
		await expect(attack(own.users[0], guard.id)).rejects.toThrow('clanWar.quota');
	});

	it('keeps a place for the guards of the player, so that they do defend', async () => {
		const { own, rival } = await warOf();
		const [home, away] = [(await castleOf(own.id)).placeId, (await castleOf(rival.id)).placeId];
		const guard = await createTestDinoz({ userId: own.leader, placeId: home });
		await call(addCastleGuard, own.leader, { dinozId: guard.id });
		const raiders = [];
		for (let i = 0; i < 3; i++) raiders.push(await createTestDinoz({ userId: own.leader, placeId: away, level: 5 }));
		const attack = (dinozId: number) => call(attackClanCastle, own.leader, { dinozId, clanId: rival.id });
		for (const raider of raiders.slice(0, 2)) await attack(raider.id);
		await expect(attack(raiders[2].id)).rejects.toThrow('clanWar.playerLimit');

		const foe = await createTestDinoz({ userId: rival.leader, placeId: home });
		await call(attackClanCastle, rival.leader, { dinozId: foe.id, clanId: own.id });
		expect(await prisma.clanWarAssault.findFirst({ where: { side: 'defender' } })).toMatchObject({ defenders: 1 });

		// Once withdrawn, the guard that fought still counts: a third raider does not fit, nor a new guard.
		await call(removeCastleGuard, own.leader, { dinozId: guard.id });
		await expect(attack(raiders[2].id)).rejects.toThrow('clanWar.playerLimit');
		const late = await createTestDinoz({ userId: own.leader, placeId: home });
		await expect(call(addCastleGuard, own.leader, { dinozId: late.id })).rejects.toThrow('clanWar.playerLimit');
		const blocked = (await view(own.leader, own.id)).member?.candidates.find(dinoz => dinoz.dinozId === late.id);
		expect(blocked?.blocked).toBe('playerLimit');
	});

	it('brings the castle down: the war is won, the others stop and the guards go free', async () => {
		const { own, rival, war } = await warOf();
		const third = await createClan('Charlie');
		await call(buildClanCastle, third.leader);
		await prisma.clanWarCastle.updateMany({ data: { castleMana: 1_000, settledAt: new Date() } });
		await createTestDinoz({ userId: third.leader, level: 20 });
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
		expect(ruins.castleMana).toBeCloseTo(1_000 * (1 - 0.25 * (6 / 300) - 0.1));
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
		await createTestDinoz({ userId: third.leader, level: 20 });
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
