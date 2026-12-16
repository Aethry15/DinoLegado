import { CLAN_BATTLE_MAX_RANKED_DINOZ_PER_CLAN } from '@dinorpg/core/models/clan/clanBattle.js';
import { beforeEach, describe, expect, it } from 'vitest';

import { getClanBattle, joinClanBattle, openClanBattle } from '../../src/Clan/Service/clanBattle.service.js';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

beforeEach(async () => {
	await cleanDatabase();
});

type Reply = Parameters<typeof joinClanBattle>[1];
const reply = { header: () => undefined, send: () => undefined } as unknown as Reply;

async function join(userId: string, battleId: number, dinozId: number) {
	const req = { params: { battleId }, user: { id: userId }, body: { dinozId } } as unknown as Parameters<
		typeof joinClanBattle
	>[0];
	await joinClanBattle(req, reply);
}

async function viewOf(userId: string, battleId: number) {
	let view: any;
	const req = { params: { battleId }, user: { id: userId } } as unknown as Parameters<typeof getClanBattle>[0];
	await getClanBattle(req, {
		header: () => undefined,
		send: (v: unknown) => {
			view = v;
		}
	} as unknown as Reply);
	return view;
}

describe('rank-egg Dinoz on a clan battle board', () => {
	it('lets each clan bring 4 of them over the whole battle, a returning one keeping its place', async () => {
		expect(CLAN_BATTLE_MAX_RANKED_DINOZ_PER_CLAN).toBe(4);
		const leaderA = await createTestUser();
		const leaderB = await createTestUser();
		const alpha = await prisma.clan.create({ data: { name: 'Alpha', leaderId: leaderA.id, langs: [] } });
		const bravo = await prisma.clan.create({ data: { name: 'Bravo', leaderId: leaderB.id, langs: [] } });
		const battle = await openClanBattle(prisma, alpha.id, bravo.id, new Date(Date.now() - 1000));
		const member = async (clanId: number) => {
			const user = await createTestUser();
			await prisma.user.update({ where: { id: user.id }, data: { clanId } });
			return user;
		};
		const ranked = async (userId: string, rank: string) => {
			const dinoz = await createTestDinoz({ userId, placeId: battle.placeId });
			await prisma.dinoz.update({ where: { id: dinoz.id }, data: { clanEggRank: rank } });
			return dinoz;
		};

		// Two players of Alpha (3 Dinoz each at most) bring 4 rank Dinoz between them.
		const p1 = await member(alpha.id);
		const p2 = await member(alpha.id);
		const r1 = await ranked(p1.id, 'F');
		await join(p1.id, battle.id, r1.id);
		await join(p1.id, battle.id, (await ranked(p1.id, 'SSS')).id);
		await join(p2.id, battle.id, (await ranked(p2.id, 'A')).id);
		await join(p2.id, battle.id, (await ranked(p2.id, 'C')).id);

		// The fifth is refused, and shows why in the list.
		const fifth = await ranked(p2.id, 'B');
		await expect(join(p2.id, battle.id, fifth.id)).rejects.toThrow('clanBattle.rankLimit');
		const view = await viewOf(p2.id, battle.id);
		expect(view.viewer.rankedUsed).toBe(4);
		expect(view.viewer.candidates.find((c: any) => c.dinozId === fifth.id)?.blocked).toBe('rankLimit');

		// One that left still counts: the fifth stays out, but the one that left may come back.
		await prisma.clanBattleDinoz.updateMany({
			where: { battleId: battle.id, dinozId: r1.id },
			data: { state: 'left' }
		});
		await expect(join(p2.id, battle.id, fifth.id)).rejects.toThrow('clanBattle.rankLimit');
		await join(p1.id, battle.id, r1.id);
		expect(await prisma.clanBattleDinoz.count({ where: { battleId: battle.id, side: 'left', state: 'active' } })).toBe(
			4
		);

		// A Dinoz without a rank is not concerned.
		const p3 = await member(alpha.id);
		await join(p3.id, battle.id, (await createTestDinoz({ userId: p3.id, placeId: battle.placeId })).id);

		// The other clan has its own 4.
		const q1 = await member(bravo.id);
		await join(q1.id, battle.id, (await ranked(q1.id, 'S')).id);
		expect((await viewOf(q1.id, battle.id)).viewer.rankedUsed).toBe(1);
	});
});
