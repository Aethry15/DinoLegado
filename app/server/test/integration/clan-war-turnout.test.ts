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
	attackClanCastle,
	buildClanCastle,
	declareClanWar,
	getClanWar
} from '../../src/Clan/Service/clanWar.service.js';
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

const castleOf = (clanId: number) => prisma.clanWarCastle.findFirstOrThrow({ where: { clanId } });
const everybodyLogsIn = () => prisma.user.updateMany({ data: { lastLogin: new Date() } });

beforeEach(async () => {
	await cleanDatabase();
	vi.useFakeTimers({ toFake: ['Date'] });
	at(1);
	await prisma.clanWarSeason.create({ data: { startAt: START } });
});
afterEach(() => vi.useRealTimers());

describe('days taking part', () => {
	const post = async (userId: string, clanId: number) => {
		const { placeId } = await castleOf(clanId);
		const dinoz = await createTestDinoz({ userId, placeId });
		await call(addCastleGuard, userId, { dinozId: dinoz.id });
	};
	const daysOf = async (userId: string, clanId: number) => (await view(userId, clanId)).member?.days;

	it('are counted once each, for whoever defends or attacks', async () => {
		const own = await createClan('Alpha', 2);
		expect(await daysOf(own.leader, own.id)).toBe(0);
		await post(own.leader, own.id);
		await post(own.leader, own.id);
		expect(await daysOf(own.leader, own.id)).toBe(1);
		expect(await daysOf(own.users[1], own.id)).toBe(0);
		// The guard stays there: its player only has to log in.
		midnight(1);
		await everybodyLogsIn();
		await advanceClanWar();
		expect(await daysOf(own.leader, own.id)).toBe(2);
		midnight(2);
		await advanceClanWar();
		await advanceClanWar();
		expect(await prisma.clanWarTurnout.count()).toBe(2);
		expect((await prisma.clanWarSeason.findFirstOrThrow()).settledDay).toBe(dayOf(START) + 1);
		expect((await view(own.leader, own.id)).member).toMatchObject({ days: 2, prizeDays: 7 });
	});

	it('leave out the guards of players who have not logged in', async () => {
		const own = await createClan('Alpha', 2);
		for (const userId of own.users) await post(userId, own.id);
		midnight(1);
		expect(await daysOf(own.leader, own.id)).toBe(1);
		await prisma.user.update({ where: { id: own.leader }, data: { lastLogin: new Date() } });
		expect(await daysOf(own.leader, own.id)).toBe(2);
		expect(await daysOf(own.users[1], own.id)).toBe(1);
	});

	it('count for whoever attacks, and for the guards of a castle that falls', async () => {
		const own = await createClan('Alpha');
		const other = await createClan('Bravo');
		at(49);
		await everybodyLogsIn();
		await call(declareClanWar, own.leader, { clanId: other.id });
		at(49.5);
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
		expect((await castleOf(other.id)).ruinedAt).not.toBeNull();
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
