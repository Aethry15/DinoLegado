import { beforeEach, expect, it } from 'vitest';

import type { Prisma } from '../../prisma/index.js';
import {
	getClanBattle,
	getClanBattleReplay,
	isInChampionshipBattle,
	joinClanBattle,
	leaveClanBattle,
	moveClanBattle,
	openClanBattle
} from '../../src/Clan/Service/clanBattle.service.js';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

beforeEach(async () => {
	await cleanDatabase();
	await prisma.secret.create({ data: { key: 'itinerant', value: '1' } });
});

async function call(handler: unknown, userId: string, extra: object): Promise<any> {
	let sent: unknown;
	const reply = { header: () => reply, send: (value: unknown) => (sent = value) };
	await (handler as (req: unknown, reply: unknown) => Promise<unknown>)({ user: { id: userId }, ...extra }, reply);
	return sent;
}

async function scene() {
	const user = await createTestUser();
	const rival = await createTestUser();
	const left = await prisma.clan.create({ data: { name: 'Alpha', leaderId: user.id, langs: [] } });
	const right = await prisma.clan.create({ data: { name: 'Bravo', leaderId: rival.id, langs: [] } });
	const startAt = new Date(Date.now() - 5000);
	const battle = await openClanBattle(prisma, left.id, right.id, startAt);
	const championship = await prisma.clanChampionship.create({
		data: { startAt, registrationAt: startAt, registrationEndAt: startAt, phase: 'groups' }
	});
	await prisma.clanChampionshipMatch.create({
		data: { championshipId: championship.id, battleId: battle.id, slot: 1, round: 1 }
	});
	await prisma.user.update({ where: { id: user.id }, data: { clanId: left.id } });
	await prisma.clanMember.create({
		data: { clanId: left.id, userId: user.id, dateJoin: new Date(+startAt - 1000) }
	});
	const dinoz = async (data: Prisma.DinozUncheckedUpdateInput = {}) => {
		const { id } = await createTestDinoz({ userId: user.id, placeId: battle.placeId });
		return (await prisma.dinoz.update({ where: { id }, data })).id;
	};
	return { userId: user.id, battle, dinoz };
}

it.each([false, true])('rejects enemy entry without spending moves (occupied: %s)', async occupied => {
	const { userId, battle, dinoz } = await scene();
	const battleId = battle.id;
	const dinozId = await dinoz();
	const data = { battleId, dinozId, side: 'left' as const, x: 18, y: 4, moves: 2, movesSince: new Date() };
	const row = await prisma.clanBattleDinoz.create({ data });
	if (occupied) {
		const rival = await createTestUser();
		const target = await createTestDinoz({ userId: rival.id, placeId: battle.placeId });
		await prisma.clanBattleDinoz.create({ data: { ...data, x: 19, side: 'right', dinozId: target.id } });
	}
	await expect(call(moveClanBattle, userId, { params: { battleId }, body: { dinozId, x: 19, y: 4 } })).rejects.toThrow(
		'clanBattle.safeColumn'
	);
	expect(await prisma.clanBattleDinoz.findUnique({ where: { id: row.id } })).toEqual(row);
	expect(await prisma.clanBattleFight.count({ where: { battleId } })).toBe(0);
});

async function replayOf(battleId: number, userId: string) {
	let cache = '';
	let snapshot: any;
	await getClanBattleReplay(
		{ params: { battleId }, user: { id: userId } } as any,
		{
			header: (key: string, value: string) => {
				if (key === 'Cache-Control') cache = value;
			},
			send: (data: unknown) => {
				snapshot = data;
			}
		} as any
	);
	return { snapshot, cache };
}

it('replays an active board without closing it or granting rewards and includes later events on reopen', async () => {
	const { battle, dinoz, userId } = await scene();
	const battleId = battle.id;
	const data = {
		battleId,
		dinozId: await dinoz(),
		side: 'left' as const,
		x: 0,
		y: 0,
		moves: 3,
		movesSince: new Date()
	};
	const row = await prisma.clanBattleDinoz.create({ data });
	const join = { unit: row.id, dinozId: row.dinozId, side: row.side, x: 0, y: 0 };
	await prisma.clanBattleEvent.create({ data: { battleId, type: 'join', data: join } });
	const first = await replayOf(battleId, userId);
	expect(first.cache).toBe('private, no-store');
	expect(first.snapshot.events).toEqual([expect.objectContaining({ type: 'join', ...join })]);
	expect(first.snapshot.units[0].id).toBe(row.id);
	await prisma.clanBattleEvent.create({ data: { battleId, type: 'move', data: { unit: row.id, x: 1, y: 0 } } });
	const next = await replayOf(battleId, userId);
	expect(first.snapshot.events).toHaveLength(1);
	expect(next.snapshot.events.map((event: { type: string }) => event.type)).toEqual(['join', 'move']);
	expect(await prisma.clanBattle.findUnique({ where: { id: battleId } })).toEqual(battle);
	expect(await prisma.clanBattleDinoz.findUnique({ where: { id: row.id } })).toEqual(row);
	expect(await prisma.clanBattleEvent.count({ where: { battleId } })).toBe(2);
});

it('keeps future battles closed and only caches the finished replay', async () => {
	const { battle, userId } = await scene();
	const where = { id: battle.id };
	await prisma.clanBattle.update({ where, data: { startAt: new Date(Date.now() + 60000) } });
	await expect(replayOf(battle.id, userId)).rejects.toThrow('clanBattle.replayNotYet');
	await prisma.clanBattle.update({ where, data: { startAt: battle.startAt, finishedAt: new Date() } });
	expect((await replayOf(battle.id, userId)).cache).toBe('private, max-age=300');
});

it('counts as spectators only the people outside the two clans, while the battle is on', async () => {
	const { battle, userId } = await scene();
	const visitor = await createTestUser();
	const other = await createTestUser();
	const elsewhere = await prisma.clan.create({ data: { name: 'Elsewhere', leaderId: other.id, langs: [] } });
	await prisma.user.update({ where: { id: other.id }, data: { clanId: elsewhere.id } });
	const rival = await createTestUser();
	await prisma.user.update({ where: { id: rival.id }, data: { clanId: battle.rightClanId } });
	const params = { battleId: battle.id };
	const spectators = async (id: string) => (await call(getClanBattle, id, { params })).spectators;
	expect(await spectators(userId)).toBe(0);
	expect(await spectators(rival.id)).toBe(0);
	expect(await spectators(visitor.id)).toBe(1);
	expect(await spectators(other.id)).toBe(2);
	expect(await spectators(userId)).toBe(2);
	// Whoever joins one of the two clans is no longer a spectator.
	await prisma.user.update({ where: { id: other.id }, data: { clanId: battle.leftClanId } });
	expect(await spectators(other.id)).toBe(1);
	await prisma.clanBattle.update({ where: { id: battle.id }, data: { finishedAt: new Date() } });
	expect(await call(getClanBattle, userId, { params })).not.toHaveProperty('spectators');
});

it('lists beside the board only the Dinoz standing on the battlefield', async () => {
	const { userId, battle, dinoz } = await scene();
	const present = await dinoz();
	await dinoz({ state: 'frozen' });
	await dinoz({ state: 'selling' });
	await dinoz({ placeId: battle.placeId + 1 });
	const view = await call(getClanBattle, userId, { params: { battleId: battle.id } });
	expect(view.viewer.candidates.map((candidate: { dinozId: number }) => candidate.dinozId)).toEqual([present]);
});

it('shows how many moves every Dinoz on the board holds, whoever its master is', async () => {
	const { battle, dinoz } = await scene();
	const dinozId = await dinoz();
	await prisma.clanBattleDinoz.create({
		data: { battleId: battle.id, dinozId, side: 'left', x: 0, y: 0, moves: 4, movesSince: new Date() }
	});
	const spectator = await createTestUser();
	const view = await call(getClanBattle, spectator.id, { params: { battleId: battle.id } });
	expect(view.dinoz).toEqual([expect.objectContaining({ dinozId, moves: 4, nextMoveAt: expect.any(String) })]);
});

it('starts again from the entry moves when a Dinoz comes back, whatever it held or waited', async () => {
	const { userId, battle, dinoz } = await scene();
	const dinozId = await dinoz();
	const act = (handler: unknown) => call(handler, userId, { params: { battleId: battle.id }, body: { dinozId } });
	const moves = async () => (await prisma.clanBattleDinoz.findFirstOrThrow({ where: { dinozId } })).moves;
	await act(joinClanBattle);
	expect(await moves()).toBe(3);
	// Off the board for an hour with 12 moves in hand: none of it is kept.
	const anHourAgo = new Date(Date.now() - 60 * 60 * 1000);
	await prisma.clanBattleDinoz.updateMany({ where: { dinozId }, data: { moves: 12, movesSince: anHourAgo } });
	await act(leaveClanBattle);
	await prisma.clanBattleDinoz.updateMany({ where: { dinozId }, data: { movesSince: anHourAgo } });
	const before = Date.now();
	await act(joinClanBattle);
	const row = await prisma.clanBattleDinoz.findFirstOrThrow({ where: { dinozId } });
	expect(row).toMatchObject({ state: 'active', moves: 3 });
	expect(row.movesSince.getTime()).toBeGreaterThanOrEqual(before - 1000);
});

it('lets a Dinoz level up once it leaves the board, and then keeps it out if it passed the cap', async () => {
	const { userId, battle, dinoz } = await scene();
	const dinozId = await dinoz({ level: 25 });
	const act = (handler: unknown) => call(handler, userId, { params: { battleId: battle.id }, body: { dinozId } });
	await act(joinClanBattle);
	expect(await isInChampionshipBattle(dinozId)).toBe(true);
	await act(leaveClanBattle);
	expect(await isInChampionshipBattle(dinozId)).toBe(false);
	await prisma.dinoz.update({ where: { id: dinozId }, data: { level: 26 } });
	await expect(act(joinClanBattle)).rejects.toThrow('clanBattle.level');
	expect(await prisma.clanBattleDinoz.findFirstOrThrow({ where: { dinozId } })).toMatchObject({ state: 'left' });
});
