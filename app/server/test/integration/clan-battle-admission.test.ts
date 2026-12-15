import { beforeEach, it, expect } from 'vitest';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestUser } from '../helpers/factories/user.factory.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { getActiveGameEvents, isEventEndingInDays } from '../../src/GameEvent/Service/gameEvent.service.js';
import { assertClanMembershipOpen } from '../../src/Clan/Service/clanChampionship.service.js';
import { getClanBattle, openClanBattle, joinClanBattle } from '../../src/Clan/Service/clanBattle.service.js';

beforeEach(async () => {
	await cleanDatabase();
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
