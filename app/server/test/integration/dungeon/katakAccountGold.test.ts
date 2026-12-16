import { getMtFlagIndex } from '@dinorpg/core/models/dungeon/dungeon.scene.js';
import { createMtDungeonSession } from '@dinorpg/core/models/dungeon/dungeon.session.js';
import { beforeEach, expect, it } from 'vitest';
import { prisma } from '../../../src/prisma.js';
import { prismaMtDungeonRunRepository as runs } from '../../../src/Dungeon/Repository/prismaMtDungeonRun.repository.js';
import { katakPileGold, settleMtDungeonGoldArrival } from '../../../src/Dungeon/Service/mtDungeonGold.service.js';
import { loadMtDungeonProgress } from '../../../src/Dungeon/Service/mtDungeonProgress.service.js';
import { getMtDungeonArchive } from '../../../src/Dungeon/Service/mtDungeonRuntime.service.js';
import { cleanDatabase } from '../../helpers/database.js';
import { createTestDinoz } from '../../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../../helpers/factories/user.factory.js';

const cfg = getMtDungeonArchive().configuration('katak_0');
const piles = cfg.map.levels.flatMap((level, l) =>
	level.rooms.flatMap(({ item }) => (item?.kind === 'IGold' ? [{ ...item, l }] : []))
);
beforeEach(async () => {
	await cleanDatabase();
});
async function prepare(userId?: string) {
	const owner = userId ?? (await createTestUser({ withTutorial: false })).id;
	const leader = await createTestDinoz({ userId: owner });
	const identity = { userId: owner, leaderDinozId: leader.id };
	const session = createMtDungeonSession(cfg);
	const { x, y, l, value } = piles.find(p => p.value === 110)!;
	const to = { x, y, l },
		from = [
			{ x: x - 1, y, l },
			{ x: x + 1, y, l },
			{ x, y: y + 1, l },
			{ x, y: y - 1, l }
		].find(p => cfg.map.levels[l]!.table[p.x]?.[p.y])!;
	const flag = getMtFlagIndex(cfg.map, l, x, y);
	session.position = from;
	expect(await runs.createIfAbsent(identity, session)).toBe(true);
	const pending = {
		...session,
		revision: 1,
		locked: true,
		pending: { kind: 'gold' as const, from, to, flag, itemValue: value }
	};
	const wallet = { userId: owner, type: 'GOLD' as const };
	const balance = async () => (await prisma.userWallet.findUniqueOrThrow({ where: { userId_type: wallet } })).amount;
	return {
		identity,
		flag,
		wallet,
		balance,
		before: await balance(),
		claim: () => settleMtDungeonGoldArrival(identity, 0, pending, cfg)
	};
}
it('prices all 16 original piles by size', () => {
	expect(piles).toHaveLength(16);
	expect(piles.map(p => katakPileGold(p.value)).sort((a, b) => a - b)).toEqual([
		3000, 5000, 5000, 5000, 6400, 8000, 8000, 9000, 9000, 9000, 10000, 10000, 13333, 16667, 20000, 20000
	]);
});
it('pays two accounts even with an empty legacy reserve, without a replay credit', async () => {
	const a = await prepare(),
		b = await prepare();
	await prisma.mtDungeonGoldPool.upsert({
		where: { dungeonId: 'katak' },
		create: { dungeonId: 'katak', initialGold: 200000, remainingGold: 0 },
		update: { remainingGold: 0 }
	});
	const awards = await Promise.all([a.claim(), b.claim()]);
	expect(awards.map(r => r.goldAwarded)).toEqual([20000, 20000]);
	await expect(a.claim()).rejects.toMatchObject({ code: 'stale-run' });
	for (const p of [a, b]) expect(await p.balance()).toBe(p.before + 20000);
	expect(await prisma.mtDungeonGoldPool.findUnique({ where: { dungeonId: 'katak' } })).toMatchObject({
		remainingGold: 0
	});
});
it('pays once across concurrent leaders and hides the pile on the next visit', async () => {
	const a = await prepare(),
		b = await prepare(a.identity.userId);
	const awards = await Promise.all([a.claim(), b.claim()]);
	expect(awards.map(r => r.goldAwarded).sort((x, y) => x - y)).toEqual([0, 20000]);
	expect(await a.balance()).toBe(a.before + 20000);
	await prisma.mtDungeonRun.deleteMany({ where: { userId: a.identity.userId } });
	expect(await loadMtDungeonProgress(b.identity, cfg.mapId, () => cfg)).toMatchObject({ katak_0: { flags: [a.flag] } });
});
it('respects historical flags without a tag', async () => {
	const a = await prepare(),
		b = await prepare(a.identity.userId);
	await prisma.mtDungeonProgress.create({
		data: { ...a.identity, dungeonId: 'katak', stageStates: { katak_0: { keys: [], flags: [a.flag], fog: null } } }
	});
	expect((await b.claim()).goldAwarded).toBe(0);
	expect(await a.balance()).toBe(a.before);
});
it('rolls back claim and flag on overflow', async () => {
	const a = await prepare();
	await prisma.userWallet.updateMany({ where: a.wallet, data: { amount: 2147483647 } });
	await expect(a.claim()).rejects.toMatchObject({ code: 'invalid-wallet' });
	await prisma.userWallet.updateMany({ where: a.wallet, data: { amount: a.before } });
	expect((await a.claim()).goldAwarded).toBe(20000);
});
