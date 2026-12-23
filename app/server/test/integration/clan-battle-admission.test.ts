import { CLAN_CHAMPIONSHIP_GROUP_ROUNDS } from '@dinorpg/core/models/clan/clanChampionship.js';
import { CLAN_JOIN_MONEY, CLAN_MAX_MEMBERS_AMOUNT } from '@dinorpg/core/models/clan/constants.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { getClanBattle, joinClanBattle, openClanBattle } from '../../src/Clan/Service/clanBattle.service.js';
import { assertClanAdmissionOpen, assertClanMembershipOpen } from '../../src/Clan/Service/clanChampionship.service.js';
import { acceptJoinClanRequest, joinClan } from '../../src/Clan/Service/clanJoinRequest.service.js';
import { getActiveGameEvents, isEventEndingInDays } from '../../src/GameEvent/Service/gameEvent.service.js';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

beforeEach(async () => {
	await cleanDatabase();
});
afterEach(() => {
	vi.useRealTimers();
});

async function drawnBracket() {
	const start = new Date('2026-12-23T20:00:12.945Z');
	const groupStart = new Date(+start - 2 * 86400000);
	const round = CLAN_CHAMPIONSHIP_GROUP_ROUNDS + 1;
	const leader = await createTestUser();
	const rival = await createTestUser();
	const { id: clanId } = await prisma.clan.create({ data: { name: 'Alpha', leaderId: leader.id, langs: [] } });
	const other = await prisma.clan.create({ data: { name: 'Bravo', leaderId: rival.id, langs: [] } });
	await prisma.clanMember.create({ data: { clanId, userId: leader.id } });
	await prisma.user.update({ where: { id: leader.id }, data: { clanId } });
	const { id: championshipId } = await prisma.clanChampionship.create({
		data: { startAt: groupStart, registrationAt: groupStart, registrationEndAt: groupStart, phase: 'finals', round }
	});
	await prisma.clanChampionshipEntry.create({ data: { championshipId, clanId } });
	const group = await openClanBattle(prisma, clanId, other.id, groupStart);
	const battle = await openClanBattle(prisma, clanId, other.id, start);
	await prisma.clanChampionshipMatch.createMany({
		data: [
			{ championshipId, round: round - 1, slot: 0, battleId: group.id },
			{ championshipId, round, slot: 0, resolvedAt: groupStart, battleId: null },
			{ championshipId, round, slot: 1, battleId: battle.id }
		]
	});
	const req = (id: string, params: Record<string, number>) =>
		({ user: { id }, params }) as unknown as Parameters<typeof joinClan>[0];
	const reply = { send: vi.fn(), header: vi.fn() } as unknown as Parameters<typeof joinClan>[1];
	const apply = (id: string) => joinClan(req(id, { clanId }), reply);
	const accept = (requestId: number) => acceptJoinClanRequest(req(leader.id, { requestId }), reply);
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(+start - 1);
	return { start, battle, clanId, other, championshipId, round, apply, accept, reply };
}

it('admits a player up to one millisecond before the first knockout and lets them fight', async () => {
	const { clanId, start, battle, apply, accept, reply } = await drawnBracket();
	const user = await createTestUser();
	const userId = user.id;
	await expect(assertClanMembershipOpen([clanId])).rejects.toThrow('clanBattle.membershipLocked');
	await apply(userId);
	const request = await prisma.clanJoinRequest.findUniqueOrThrow({ where: { userId } });
	await accept(request.id);
	const member = await prisma.clanMember.findUniqueOrThrow({ where: { userId } });
	expect(member.clanId).toBe(clanId);
	expect(member.dateJoin.getTime()).toBe(+start - 1);
	const wallet = await prisma.userWallet.findUniqueOrThrow({ where: { userId_type: { userId, type: 'GOLD' } } });
	expect(wallet.amount).toBe(user.wallets.find(w => w.type === 'GOLD')!.amount - CLAN_JOIN_MONEY);
	vi.setSystemTime(start);
	const dino = await createTestDinoz({ userId, placeId: battle.placeId });
	const req = { user: { id: userId }, params: { battleId: battle.id }, body: { dinozId: dino.id } };
	await joinClanBattle(req as unknown as Parameters<typeof joinClanBattle>[0], reply);
	expect(await prisma.clanBattleDinoz.count({ where: { battleId: battle.id, dinozId: dino.id } })).toBe(1);
});

it('blocks pending approvals and new applications at kickoff without charging or reopening between rounds', async () => {
	const { clanId, start, battle, other, round, championshipId, apply, accept } = await drawnBracket();
	const applicant = await createTestUser();
	const pending = await prisma.clanJoinRequest.create({ data: { clanId, userId: applicant.id } });
	const outsider = await createTestUser();
	const userId = outsider.id;
	vi.setSystemTime(start);
	await expect(accept(pending.id)).rejects.toThrow('clanBattle.membershipLocked');
	await expect(apply(userId)).rejects.toThrow('clanBattle.membershipLocked');
	expect(await prisma.clanJoinRequest.findUnique({ where: { userId } })).toBeNull();
	const wallet = await prisma.userWallet.findUniqueOrThrow({ where: { userId_type: { userId, type: 'GOLD' } } });
	expect(wallet.amount).toBe(outsider.wallets.find(w => w.type === 'GOLD')!.amount);
	await assertClanAdmissionOpen(other.id, prisma);
	await prisma.clanBattle.update({ where: { id: battle.id }, data: { finishedAt: battle.endAt } });
	await prisma.clanChampionship.update({ where: { id: championshipId }, data: { round: round + 1 } });
	vi.setSystemTime(+battle.endAt + 1);
	await expect(accept(pending.id)).rejects.toThrow('clanBattle.membershipLocked');
	expect(await prisma.clanMember.findUnique({ where: { userId: applicant.id } })).toBeNull();
	await prisma.clanChampionship.update({
		where: { id: championshipId },
		data: { phase: 'finished', finishedAt: new Date() }
	});
	await accept(pending.id);
	expect(await prisma.clanMember.count({ where: { userId: applicant.id, clanId } })).toBe(1);
});

it('keeps the last available place unique when two requests are accepted together', async () => {
	const { clanId, accept } = await drawnBracket();
	for (let i = 1; i < CLAN_MAX_MEMBERS_AMOUNT - 1; i++) {
		const { id: userId } = await createTestUser();
		await prisma.clanMember.create({ data: { clanId, userId } });
	}
	const requests = await Promise.all(
		[1, 2].map(async () => {
			const { id: userId } = await createTestUser();
			return prisma.clanJoinRequest.create({ data: { clanId, userId } });
		})
	);
	const results = await Promise.allSettled(requests.map(r => accept(r.id)));
	expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
	expect(results.find(r => r.status === 'rejected')?.reason.message).toBe('clan.join.clanIsFull');
	expect(await prisma.clanMember.count({ where: { clanId } })).toBe(CLAN_MAX_MEMBERS_AMOUNT);
	expect(await prisma.clanJoinRequest.count({ where: { clanId } })).toBe(1);
});

it('keeps Christmas active without locking clans and preserves the other events', () => {
	for (const day of [16, 20, 25]) {
		const date = new Date(Date.UTC(2026, 11, day, 12));
		expect(getActiveGameEvents(date).some(e => e.event === 'CHRISTMAS')).toBe(true);
		expect(isEventEndingInDays(10, date)).toBe(false);
	}
	expect(isEventEndingInDays(10, new Date('2026-06-29T12:00:00Z'))).toBe(true);
});
it.each(['late', 'before', 'outside', 'exact'])('checks membership at battle start: %s', async mode => {
	const a = await createTestUser(),
		b = await createTestUser(),
		u = await createTestUser();
	const left = await prisma.clan.create({ data: { name: 'Alpha', leaderId: a.id, langs: [] } });
	const right = await prisma.clan.create({ data: { name: 'Bravo', leaderId: b.id, langs: [] } });
	const startAt = new Date(Date.now() - 5000);
	const battle = await openClanBattle(prisma, left.id, right.id, startAt);
	const userId = u.id,
		clanId = left.id;
	await prisma.user.update({ where: { id: userId }, data: { clanId } });
	await prisma.clanMember.create({
		data: { clanId, userId, dateJoin: new Date(+startAt + (mode === 'before' ? -1 : mode === 'exact' ? 0 : 1)) }
	});
	const d = await createTestDinoz({ userId, placeId: battle.placeId });
	const champ = await prisma.clanChampionship.create({
		data: { startAt, registrationAt: startAt, registrationEndAt: startAt, phase: 'groups' }
	});
	const championshipId = champ.id;
	if (mode !== 'outside')
		await prisma.clanChampionshipMatch.create({ data: { championshipId, battleId: battle.id, slot: 1, round: 1 } });
	const req = (battleId: number) =>
		({ params: { battleId }, user: { id: userId }, body: { dinozId: d.id } }) as unknown as Parameters<
			typeof joinClanBattle
		>[0];
	let view: any;
	const reply = {
		header: () => undefined,
		send: (v: unknown) => {
			view = v;
		}
	} as unknown as Parameters<typeof joinClanBattle>[1];
	await getClanBattle(req(battle.id), reply);
	if (mode === 'late' || mode === 'exact') {
		expect(view.viewer.candidates[0].blocked).toBe('lateJoin');
		await expect(joinClanBattle(req(battle.id), reply)).rejects.toThrow('clanBattle.lateJoin');
		expect(await prisma.clanBattleDinoz.count({ where: { battleId: battle.id } })).toBe(0);
		const next = await openClanBattle(prisma, left.id, right.id, new Date(Date.now() - 100));
		await prisma.clanChampionshipMatch.create({ data: { championshipId, battleId: next.id, slot: 1, round: 2 } });
		await prisma.dinoz.update({ where: { id: d.id }, data: { placeId: next.placeId } });
		await joinClanBattle(req(next.id), reply);
		expect(await prisma.clanBattleDinoz.count({ where: { battleId: next.id } })).toBe(1);
	} else {
		expect(view.viewer.candidates[0].blocked).toBeUndefined();
		await joinClanBattle(req(battle.id), reply);
		expect(await prisma.clanBattleDinoz.count({ where: { battleId: battle.id } })).toBe(1);
	}
	await prisma.clanChampionshipEntry.create({ data: { championshipId, clanId } });
	await assertClanMembershipOpen([clanId]);
	await prisma.clanChampionship.update({ where: { id: championshipId }, data: { phase: 'finals' } });
	await expect(assertClanMembershipOpen([clanId])).rejects.toThrow('clanBattle.membershipLocked');
});
it('keeps the board secret until the battle starts, showing only the clans', async () => {
	const a = await createTestUser(),
		b = await createTestUser();
	const left = await prisma.clan.create({ data: { name: 'Alpha', leaderId: a.id, langs: [] } });
	const right = await prisma.clan.create({ data: { name: 'Bravo', leaderId: b.id, langs: [] } });
	await prisma.user.update({ where: { id: a.id }, data: { clanId: left.id } });
	const battle = await openClanBattle(prisma, left.id, right.id, new Date(Date.now() + 24 * 3600 * 1000));
	const stored = await prisma.clanBattle.findUniqueOrThrow({ where: { id: battle.id }, select: { obstacles: true } });
	expect((stored.obstacles as unknown[]).length).toBeGreaterThan(0);
	const look = async () => {
		let view: any;
		const req = { params: { battleId: battle.id }, user: { id: a.id } } as unknown as Parameters<
			typeof getClanBattle
		>[0];
		const reply = {
			header: () => undefined,
			send: (v: unknown) => {
				view = v;
			}
		} as unknown as Parameters<typeof getClanBattle>[1];
		await getClanBattle(req, reply);
		return view;
	};
	const waiting = await look();
	expect(waiting.status).toBe('scheduled');
	expect(waiting.obstacles).toEqual([]);
	expect([waiting.left.name, waiting.right.name]).toEqual(['Alpha', 'Bravo']);
	await prisma.clanBattle.update({ where: { id: battle.id }, data: { startAt: new Date(Date.now() - 1000) } });
	const started = await look();
	expect(started.status).toBe('active');
	expect(started.obstacles).toEqual(stored.obstacles);
});
