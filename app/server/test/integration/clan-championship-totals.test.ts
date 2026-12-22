import type { ClanBattleLoss } from '@dinorpg/core/models/clan/clanBattle.js';
import { beforeEach, expect, it } from 'vitest';

import type { Prisma } from '../../prisma/index.js';
import { moveClanBattle, openClanBattle } from '../../src/Clan/Service/clanBattle.service.js';
import { getClanMembersList } from '../../src/Clan/Service/clanMember.service.js';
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
	const [ana, idle, rival] = [await createTestUser(), await createTestUser(), await createTestUser()];
	const left = await prisma.clan.create({ data: { name: 'Alpha', leaderId: ana.id, langs: [] } });
	const right = await prisma.clan.create({ data: { name: 'Bravo', leaderId: rival.id, langs: [] } });
	const startAt = new Date(Date.now() - 5000);
	const battle = await openClanBattle(prisma, left.id, right.id, startAt);
	await prisma.clanBattle.update({ where: { id: battle.id }, data: { obstacles: [] } });
	const { id: championshipId } = await prisma.clanChampionship.create({
		data: { startAt, registrationAt: startAt, registrationEndAt: startAt, phase: 'groups' }
	});
	await prisma.clanChampionshipMatch.create({ data: { championshipId, battleId: battle.id, slot: 1, round: 1 } });
	for (const clanId of [left.id, right.id])
		await prisma.clanChampionshipEntry.create({ data: { championshipId, clanId } });
	for (const [user, clan] of [
		[ana, left],
		[idle, left],
		[rival, right]
	] as const) {
		await prisma.user.update({ where: { id: user.id }, data: { clanId: clan.id } });
		await prisma.clanMember.create({
			data: { clanId: clan.id, userId: user.id, dateJoin: new Date(+startAt - 1000) }
		});
	}
	const place = async (userId: string, side: 'left' | 'right', x: number, y: number) => {
		const { id: dinozId } = await createTestDinoz({ userId, placeId: battle.placeId, life: 300, maxLife: 300 });
		await prisma.clanBattleDinoz.create({
			data: { battleId: battle.id, dinozId, side, x, y, moves: 5, movesSince: new Date() }
		});
		return dinozId;
	};
	const totals = async (clanId: number, viewer = ana.id) => {
		const members = await call(getClanMembersList, viewer, { params: { clanId } });
		return Object.fromEntries(members.map((m: any) => [m.userId, m.championship]));
	};
	return { ana, idle, rival, left, right, battle, championshipId, place, totals };
}

it('adds up, for each member, what their Dinoz dealt and lost since the championship started', async () => {
	const { ana, idle, rival, left, right, battle, place, totals } = await scene();
	const first = await place(ana.id, 'left', 9, 4);
	const second = await place(ana.id, 'left', 9, 6);
	await place(rival.id, 'right', 10, 4);
	await place(rival.id, 'right', 10, 6);
	expect((await totals(left.id))[ana.id]).toEqual({ dealt: 0, lost: 0 });

	const params = { battleId: battle.id };
	await call(moveClanBattle, ana.id, { params, body: { dinozId: first, x: 10, y: 4 } });
	await call(moveClanBattle, ana.id, { params, body: { dinozId: second, x: 10, y: 6 } });

	const fights = await prisma.clanBattleFight.findMany({ where: { battleId: battle.id } });
	expect(fights).toHaveLength(2);
	const losses = fights.flatMap(fight => fight.losses as unknown as ClanBattleLoss[]);
	const sum = (side: string, key: 'dealt' | 'lost') =>
		losses.filter(loss => loss.side === side).reduce((total, loss) => total + loss[key]!, 0);
	const mine = await totals(left.id);
	expect(mine[ana.id]).toEqual({ dealt: sum('left', 'dealt'), lost: sum('left', 'lost') });
	expect(mine[idle.id]).toEqual({ dealt: 0, lost: 0 });
	expect((await totals(right.id, rival.id))[rival.id]).toEqual({
		dealt: sum('right', 'dealt'),
		lost: sum('right', 'lost')
	});
	expect((await totals(right.id))[rival.id]).toBeUndefined();
	// These Dinoz have no way to heal or hurt themselves: what one side loses, the other dealt.
	expect(sum('left', 'dealt')).toBeGreaterThanOrEqual(sum('right', 'lost'));
	expect(sum('right', 'dealt')).toBeGreaterThanOrEqual(sum('left', 'lost'));
	expect(sum('left', 'dealt')).toBeGreaterThan(0);

	// A fight recorded before the damage was kept gets it from its replay, and keeps it.
	for (const fight of fights) {
		const old = (fight.losses as unknown as ClanBattleLoss[]).map(({ dealt: _, ...loss }) => loss);
		await prisma.clanBattleFight.update({
			where: { id: fight.id },
			data: { losses: old as unknown as Prisma.InputJsonArray }
		});
	}
	expect(await totals(left.id)).toEqual(mine);
	expect(await prisma.clanBattleFight.findMany({ where: { battleId: battle.id }, orderBy: { id: 'asc' } })).toEqual(
		[...fights].sort((a, b) => a.id - b.id)
	);
});

it('only sends the totals during a championship the clan takes part in', async () => {
	const { ana, left, championshipId, totals } = await scene();
	const where = { id: championshipId };
	expect((await totals(left.id))[ana.id]).toBeDefined();
	await prisma.clanChampionship.update({ where, data: { phase: 'registration' } });
	expect((await totals(left.id))[ana.id]).toBeUndefined();
	await prisma.clanChampionship.update({ where, data: { phase: 'finished', finishedAt: new Date(0) } });
	expect((await totals(left.id))[ana.id]).toBeUndefined();
	await prisma.clanChampionship.update({ where, data: { phase: 'finals', finishedAt: null } });
	await prisma.clanChampionshipEntry.deleteMany({ where: { clanId: left.id } });
	expect((await totals(left.id))[ana.id]).toBeUndefined();
});
