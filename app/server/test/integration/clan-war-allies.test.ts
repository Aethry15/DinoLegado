import { clanWarSeasonDates } from '@dinorpg/core/models/clan/clanWar.js';
import type { ClanWarView } from '@dinorpg/core/models/clan/clanWarView.js';
import { ingredientList } from '@dinorpg/core/models/ingredients/ingredientList.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { NotificationType } from '@dinorpg/core/models/notif/notifType.js';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MoneyType } from '../../../prisma/index.js';
import {
	addCastleGuard,
	advanceClanWar,
	askClanAlliance,
	attackClanCastle,
	buildClanCastle,
	declareClanWar,
	dropClanAllianceRequest,
	getClanWar,
	repairAllyCastle
} from '../../src/Clan/Service/clanWar.service.js';
import { type DinozActionReads, singleDinozReads } from '../../src/Dinoz/Service/dinozActionReads.service.js';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

const HOUR = 60 * 60 * 1000;
const START = new Date('2027-02-01T20:00:00Z');
const season = clanWarSeasonDates(START);
/** The day of a date, in UTC. */
const dayOf = (date: Date) => Math.floor(date.getTime() / (24 * HOUR));

const at = (hours: number) => vi.setSystemTime(START.getTime() + hours * HOUR);
/** The first minute of the nth day of the season, in UTC. */
const midnight = (day: number) => vi.setSystemTime((dayOf(START) + day) * 24 * HOUR + 60_000);
type Handler = (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>;

async function call<T = ClanWarView>(handler: Handler, userId: string, body: object = {}, params: object = {}) {
	let sent: unknown;
	const reply = { header: vi.fn(), send: (value: unknown) => (sent = value) } as unknown as FastifyReply;
	await handler({ user: { id: userId }, body, params } as unknown as FastifyRequest, reply);
	return sent as T;
}
const view = async (userId: string, clanId: number) =>
	(await call<{ war: ClanWarView | null }>(getClanWar, userId, {}, { clanId })).war!;

/** A clan with its castle. */
async function createClan(name: string, players = 1) {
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
		data: Object.values(ingredientList).map(({ ingredientId }) => ({
			clanId: clan.id,
			ingredientId,
			quantity: 100_000
		}))
	});
	await call(buildClanCastle, users[0].id);
	return { id: clan.id, leader: users[0].id, users: users.map(user => user.id) };
}
type TestClan = Awaited<ReturnType<typeof createClan>>;

/** What the page of a Dinoz offers about the castles. */
const castlesOf = (userId: string, dinoz: Parameters<DinozActionReads['castles']>[0]) =>
	singleDinozReads(userId).castles(dinoz);
const castleOf = (clanId: number) => prisma.clanWarCastle.findFirstOrThrow({ where: { clanId } });
const manaOf = async (clanId: number) => {
	const { castleMana, savedMana } = await castleOf(clanId);
	return castleMana + savedMana;
};
const everybodyLogsIn = () => prisma.user.updateMany({ data: { lastLogin: new Date() } });

async function ally(one: TestClan, other: TestClan) {
	await call(askClanAlliance, one.leader, { clanId: other.id });
	await call(askClanAlliance, other.leader, { clanId: one.id });
}

beforeEach(async () => {
	await cleanDatabase();
	vi.useFakeTimers({ toFake: ['Date'] });
	at(1);
	await prisma.clanWarSeason.create({ data: { startAt: START } });
});
afterEach(() => vi.useRealTimers());

describe('alliances', () => {
	const stateOf = async (clan: TestClan, other: TestClan) =>
		(await view(clan.leader, clan.id)).ranking.find(row => row.clanId === other.id)?.alliance;

	it('are asked by one clan and made when the other agrees', async () => {
		const own = await createClan('Alpha', 2);
		const other = await createClan('Bravo', 2);
		expect(await stateOf(own, other)).toBe('open');
		await call(askClanAlliance, own.leader, { clanId: other.id });
		await call(askClanAlliance, own.leader, { clanId: other.id });
		expect(await prisma.notification.count({ where: { type: NotificationType.CLAN_ALLIANCE_ASKED } })).toBe(2);
		expect(await stateOf(own, other)).toBe('asked');
		expect((await view(own.leader, own.id)).allies).toEqual([]);
		expect((await view(other.leader, other.id)).member?.allianceRequests).toEqual([{ clanId: own.id, name: 'Alpha' }]);
		// Only those who lead the war answer.
		expect((await view(other.users[1], other.id)).member?.allianceRequests).toEqual([]);
		await expect(call(askClanAlliance, other.users[1], { clanId: own.id })).rejects.toThrow();

		await call(askClanAlliance, other.leader, { clanId: own.id });
		expect(await prisma.notification.count({ where: { type: NotificationType.CLAN_ALLIANCE_MADE } })).toBe(4);
		expect(await stateOf(own, other)).toBe('allied');
		const { placeId } = await castleOf(other.id);
		expect((await view(own.leader, own.id)).member?.allies).toMatchObject([
			{ clanId: other.id, name: 'Bravo', placeId }
		]);
		// Everybody sees who the allies are, but not where their castles stand.
		const stranger = await createTestUser();
		const seen = await view(stranger.id, own.id);
		expect([seen.allies, seen.member]).toEqual([[{ clanId: other.id, name: 'Bravo' }], null]);
	});

	it('may be taken back or turned down until they are made', async () => {
		const own = await createClan('Alpha');
		const other = await createClan('Bravo');
		for (const clan of [own, other]) {
			await call(askClanAlliance, own.leader, { clanId: other.id });
			await call(dropClanAllianceRequest, clan.leader, { clanId: clan === own ? other.id : own.id });
			expect(await prisma.clanWarAlliance.count()).toBe(0);
		}
		await ally(own, other);
		await call(dropClanAllianceRequest, own.leader, { clanId: other.id });
		expect((await view(own.leader, own.id)).allies).toHaveLength(1);
	});

	it('are 2 at most, and only made during the truce', async () => {
		const [own, second, third, fourth] = [
			await createClan('Alpha'),
			await createClan('Bravo'),
			await createClan('Charlie'),
			await createClan('Delta')
		];
		await call(askClanAlliance, fourth.leader, { clanId: own.id });
		await ally(own, second);
		await ally(own, third);
		// What was still waiting for an answer goes away.
		expect((await view(own.leader, own.id)).member?.allianceRequests).toEqual([]);
		await expect(call(askClanAlliance, own.leader, { clanId: fourth.id })).rejects.toThrow('alliance.full');
		await expect(call(askClanAlliance, fourth.leader, { clanId: own.id })).rejects.toThrow('alliance.rivalFull');
		await call(askClanAlliance, fourth.leader, { clanId: second.id });
		at(49);
		await expect(call(askClanAlliance, second.leader, { clanId: fourth.id })).rejects.toThrow('alliance.phase');
		const late = await view(second.leader, second.id);
		expect(late.member?.allianceRequests).toEqual([]);
		expect(late.ranking.every(row => row.alliance === undefined)).toBe(true);
		expect(late.allies).toEqual([{ clanId: own.id, name: 'Alpha' }]);
	});

	it('do not keep two clans from declaring war on each other and fighting it', async () => {
		const own = await createClan('Alpha');
		const other = await createClan('Bravo');
		await ally(own, other);
		at(49);
		await everybodyLogsIn();
		await call(declareClanWar, own.leader, { clanId: other.id });
		const { placeId, life } = await castleOf(other.id);
		const dinoz = await createTestDinoz({ userId: own.leader, placeId, level: 20, life: 5_000, maxLife: 5_000 });
		expect((await castlesOf(own.leader, dinoz)).targets).toEqual([{ clanId: other.id, name: 'Bravo' }]);
		await call(attackClanCastle, own.leader, { dinozId: dinoz.id, clanId: other.id });
		expect((await castleOf(other.id)).life).toBeLessThan(life);
		expect((await view(own.leader, own.id)).allies).toEqual([{ clanId: other.id, name: 'Bravo' }]);
	});
});

describe('repairs', () => {
	it('give 3 life points to the wall of an ally, once a day for each player', async () => {
		const own = await createClan('Alpha', 2);
		const other = await createClan('Bravo');
		const stranger = await createClan('Charlie');
		await ally(own, other);
		at(50);
		await everybodyLogsIn();
		const { placeId } = await castleOf(other.id);
		const dinoz = await createTestDinoz({ userId: own.leader, placeId, level: 1 });
		const mend = (userId: string, dinozId: number, clanId = other.id) =>
			call<{ life: number }>(repairAllyCastle, userId, { dinozId, clanId });

		expect((await castlesOf(own.leader, dinoz)).repairs).toEqual([]);
		await expect(mend(own.leader, dinoz.id)).rejects.toThrow('wallWhole');
		await prisma.clanWarCastle.updateMany({ data: { life: 100 } });
		await expect(mend(own.leader, dinoz.id, stranger.id)).rejects.toThrow('notAllied');
		const away = await createTestDinoz({ userId: own.leader, placeId: placeId === 1 ? 2 : 1 });
		await expect(mend(own.leader, away.id)).rejects.toThrow('elsewhere');

		expect((await castlesOf(own.leader, dinoz)).repairs).toEqual([{ clanId: other.id, name: 'Bravo' }]);
		expect(await mend(own.leader, dinoz.id)).toEqual({ life: 3 });
		expect((await castleOf(other.id)).life).toBe(103);
		expect((await castlesOf(own.leader, dinoz)).repairs).toEqual([]);
		await expect(mend(own.leader, dinoz.id)).rejects.toThrow('repairDone');
		// It counts as taking part.
		expect((await view(own.leader, own.id)).member).toMatchObject({
			turnout: { players: 1, played: true, days: 1 },
			allies: [{ life: 103, repaired: 3, maxRepaired: 30 }]
		});

		await prisma.clanWarCastle.updateMany({ data: { life: 299 } });
		const second = await createTestDinoz({ userId: own.users[1], placeId });
		expect(await mend(own.users[1], second.id)).toEqual({ life: 1 });
		midnight(3);
		await prisma.clanWarCastle.updateMany({ data: { life: 100 } });
		expect(await mend(own.leader, dinoz.id)).toEqual({ life: 3 });
	});

	it('stop at 30 life points a day from the same clan, and in the ruins', async () => {
		const own = await createClan('Alpha', 11);
		const other = await createClan('Bravo');
		await ally(own, other);
		at(50);
		await prisma.clanWarCastle.updateMany({ data: { life: 100 } });
		const { placeId } = await castleOf(other.id);
		const dinoz = await Promise.all(own.users.map(userId => createTestDinoz({ userId, placeId })));
		for (const [index, userId] of own.users.slice(0, 10).entries()) {
			await call(repairAllyCastle, userId, { dinozId: dinoz[index].id, clanId: other.id });
		}
		expect((await castleOf(other.id)).life).toBe(130);
		const last = { dinozId: dinoz[10].id, clanId: other.id };
		expect((await castlesOf(own.users[10], dinoz[10])).repairs).toEqual([]);
		await expect(call(repairAllyCastle, own.users[10], last)).rejects.toThrow('repairsFull');
		midnight(3);
		await prisma.clanWarCastle.updateMany({
			where: { clanId: other.id },
			data: { life: 0, rebuildAt: new Date(Date.now() + HOUR) }
		});
		await expect(call(repairAllyCastle, own.users[10], last)).rejects.toThrow('inRuins');
		expect((await view(own.leader, own.id)).member?.allies[0].placeId).toBeNull();
	});
});

describe('turnout', () => {
	const post = async (userId: string, clanId: number) => {
		const { placeId } = await castleOf(clanId);
		const dinoz = await createTestDinoz({ userId, placeId });
		await call(addCastleGuard, userId, { dinozId: dinoz.id });
	};

	it('becomes mana every night, once, with the cauldrons shared with the allies', async () => {
		const own = await createClan('Alpha', 6);
		const other = await createClan('Bravo', 1);
		const alone = await createClan('Charlie', 6);
		await ally(own, other);
		for (const userId of own.users.slice(0, 3)) await post(userId, own.id);
		await post(other.leader, other.id);
		const today = (await view(own.leader, own.id)).member!;
		// 3 of 6 members, and the only member of a clan that counts as 5.
		expect(today.turnout).toMatchObject({ players: 3, members: 6, mana: 75, maxMana: 150, played: true });
		expect(today.allies[0]).toMatchObject({ cauldron: 8, maxCauldron: 25 });
		const clans = [own, other, alone];
		const mana = () => Promise.all(clans.map(clan => manaOf(clan.id)));
		await advanceClanWar();
		const before = await mana();

		midnight(1);
		await advanceClanWar();
		const passed = (await mana()).map((value, index) => value - before[index]);
		// Whatever the castles make by themselves is the same for the three.
		expect(passed[0] - passed[2]).toBeCloseTo(75 + 8.75, 1);
		expect(passed[1] - passed[2]).toBeCloseTo(30 + 8.75, 1);
		await advanceClanWar();
		expect((await mana()).map((value, index) => value - before[index])).toEqual(passed);
		expect((await prisma.clanWarSeason.findFirstOrThrow()).settledDay).toBe(dayOf(START));
	});

	it('leaves out the guards of players who have not logged in', async () => {
		const own = await createClan('Alpha', 2);
		for (const userId of own.users) await post(userId, own.id);
		midnight(1);
		expect((await view(own.leader, own.id)).member?.turnout).toMatchObject({ players: 0, played: false, days: 1 });
		await prisma.user.update({ where: { id: own.leader }, data: { lastLogin: new Date() } });
		expect((await view(own.leader, own.id)).member?.turnout).toMatchObject({ players: 1, played: true, days: 2 });
	});

	it('counts whoever attacks, and the guards of a castle that falls', async () => {
		const own = await createClan('Alpha');
		const other = await createClan('Bravo');
		at(49);
		await everybodyLogsIn();
		await call(declareClanWar, own.leader, { clanId: other.id });
		const { placeId } = await castleOf(other.id);
		const guard = await createTestDinoz({ userId: other.leader, placeId, life: 1 });
		await call(addCastleGuard, other.leader, { dinozId: guard.id });
		await prisma.clanWarTurnout.deleteMany();
		await prisma.clanWarCastle.updateMany({ where: { clanId: other.id }, data: { life: 1 } });
		const dinoz = await createTestDinoz({
			userId: own.leader,
			placeId,
			level: 20,
			life: 5_000,
			maxLife: 5_000,
			nbrUpFire: 40,
			nbrUpAir: 40
		});
		await call(attackClanCastle, own.leader, { dinozId: dinoz.id, clanId: other.id });
		expect((await castleOf(other.id)).rebuildAt).not.toBeNull();
		const rows = await prisma.clanWarTurnout.findMany({ orderBy: { clanId: 'asc' } });
		expect(rows.map(row => row.userId)).toEqual([own.leader, other.leader]);
	});
});

describe('prizes', () => {
	it('are paid once, by the rank of the clan, to those who took part on 7 days', async () => {
		const first = await createClan('Alpha', 3);
		const second = await createClan('Bravo');
		await prisma.clanWarCastle.updateMany({ where: { clanId: first.id }, data: { castleMana: 9_000 } });
		const { id: seasonId } = await prisma.clanWarSeason.findFirstOrThrow();
		const days = async (userId: string, clanId: number, count: number) =>
			prisma.clanWarTurnout.createMany({
				data: Array.from({ length: count }, (_, day) => ({ seasonId, day: dayOf(START) + day, userId, clanId }))
			});
		const [champion, idle, gone] = first.users;
		await days(champion, first.id, 7);
		await days(idle, first.id, 6);
		await days(gone, first.id, 20);
		await days(second.leader, second.id, 7);
		const napodino = itemList[Item.GOLDEN_NAPODINO];
		await prisma.userItems.create({
			data: { userId: champion, itemId: napodino.itemId, quantity: napodino.maxQuantity - 1 }
		});
		// Leaving the clan before the end keeps the prize.
		await prisma.clanMember.deleteMany({ where: { userId: gone } });
		await prisma.user.update({ where: { id: gone }, data: { clanId: null } });

		const prizeOf = async (userId: string) => {
			const gold = await prisma.userWallet.findUnique({ where: { userId_type: { userId, type: MoneyType.GOLD } } });
			const tickets = await prisma.userWallet.findUnique({
				where: { userId_type: { userId, type: MoneyType.TREASURE_TICKET } }
			});
			const item = await prisma.userItems.findUnique({
				where: { itemId_userId: { itemId: napodino.itemId, userId } }
			});
			return [gold?.amount ?? 0, item?.quantity ?? 0, tickets?.amount ?? 0];
		};
		const all = [champion, idle, gone, second.leader];
		const before = await Promise.all(all.map(prizeOf));
		vi.setSystemTime(season.endAt.getTime() + HOUR);
		await advanceClanWar();
		await advanceClanWar();
		const won = (await Promise.all(all.map(prizeOf))).map((prize, index) =>
			prize.map((value, i) => value - before[index][i])
		);
		expect(won).toEqual([
			[650_000, 1, 325],
			[0, 0, 0],
			[650_000, 3, 325],
			[550_000, 2, 275]
		]);
		expect(await prisma.notification.count({ where: { type: NotificationType.CLAN_WAR_REWARD } })).toBe(3);
		expect(await prisma.clanWarGuard.count()).toBe(0);
	});
});
