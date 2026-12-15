import { beforeEach, expect, it } from 'vitest';

import type { Prisma } from '../../prisma/index.js';
import { getClanBattle, moveClanBattle, openClanBattle } from '../../src/Clan/Service/clanBattle.service.js';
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
	await expect(call(moveClanBattle, userId, { params: { battleId }, body: { dinozId, x: 19, y: 4 } }))
		.rejects.toThrow('clanBattle.safeColumn');
	expect(await prisma.clanBattleDinoz.findUnique({ where: { id: row.id } })).toEqual(row);
	expect(await prisma.clanBattleFight.count({ where: { battleId } })).toBe(0);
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
