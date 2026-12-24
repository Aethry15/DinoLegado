import { DinozStatusId as S } from '@dinorpg/core/models/dinoz/statusList.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';

import { loadDialogs } from '../../src/Dialog/Controller/dialog.registry.js';
import { listAvailableDialogs, selectDialogLink, startDialog } from '../../src/Dialog/Service/dialog.service.js';
import { digWithDinoz } from '../../src/Dinoz/Service/dig.service.js';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

beforeAll(() => {
	loadDialogs();
});

beforeEach(async () => {
	await cleanDatabase();
});

async function setup(statusId: S, amount: number, miner = false) {
	const { id: userId } = await createTestUser({ withTutorial: false });
	const { id: dinozId } = await createTestDinoz({
		userId,
		placeId: miner ? PlaceEnum.MINES_DE_CORAIL : PlaceEnum.FORGES_DU_GTC
	});
	await prisma.dinozStatus.createMany({
		data: (miner ? [statusId, S.BUOY] : [statusId]).map(statusId => ({ dinozId, statusId }))
	});
	const where = { userId_type: { userId, type: 'GOLD' as const } };
	await prisma.userWallet.update({ where, data: { amount } });
	const args = { userId, dinozId, dialogId: miner ? 'coral_miner' : 'forge_smith' };
	return {
		dig: () => digWithDinoz(userId, dinozId),
		visible: async () => (await listAvailableDialogs({ userId, dinozId })).some(d => d.id === 'forge_smith'),
		start: () => startDialog(args),
		repair: (linkId: string) => selectDialogLink({ ...args, phaseId: 'begin', linkId }),
		gold: async () => (await prisma.userWallet.findUniqueOrThrow({ where })).amount,
		statuses: async () => (await prisma.dinozStatus.findMany({ where: { dinozId } })).map(s => s.statusId)
	};
}
const cases = [
	{ broken: S.BROKEN_SHOVEL, fixed: S.SHOVEL, link: 'repair' },
	{ broken: S.BROKEN_ENHANCED_SHOVEL, fixed: S.ENHANCED_SHOVEL, link: 'repair2' }
];
it.each(cases)('charges exactly 100 for $link and preserves the shovel type', async ({ broken, fixed, link }) => {
	const t = await setup(broken, 100);
	expect(await t.visible()).toBe(true);
	expect((await t.start()).links).toMatchObject([{ id: link, confirm: true }]);
	await expect(t.repair(link === 'repair' ? 'repair2' : 'repair')).rejects.toThrow();
	expect(await t.gold()).toBe(100);
	await t.repair(link);
	expect(await t.gold()).toBe(0);
	expect(await t.statuses()).toContain(fixed);
	expect(await t.statuses()).not.toContain(broken);
	expect(await t.visible()).toBe(false);
});
it.each(cases)('keeps the miner free for $link', async ({ broken, fixed, link }) => {
	const t = await setup(broken, 0, true);
	expect(await t.visible()).toBe(false);
	await t.start();
	await t.repair(link);
	expect(await t.gold()).toBe(0);
	expect(await t.statuses()).toContain(fixed);
	expect(await t.statuses()).not.toContain(broken);
});
it('preserves the broken shovel and balance when short of gold', async () => {
	const t = await setup(S.BROKEN_SHOVEL, 99);
	await t.start();
	await expect(t.repair('repair')).rejects.toThrow(/notEnoughGold|not enough gold/i);
	expect(await t.gold()).toBe(99);
	expect(await t.statuses()).toContain(S.BROKEN_SHOVEL);
	expect(await t.statuses()).not.toContain(S.SHOVEL);
});
it('charges only once on a double click', async () => {
	const t = await setup(S.BROKEN_SHOVEL, 200);
	await t.start();
	const results = await Promise.allSettled([t.repair('repair'), t.repair('repair')]);
	expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
	expect(await t.gold()).toBe(100);
	expect(await t.statuses()).toContain(S.SHOVEL);
});

it.each(cases)('does not fund repeated $link repairs through digging at the forge', async ({ fixed, broken, link }) => {
	const t = await setup(fixed, 200);

	for (const balance of [200, 100]) {
		const random = vi.spyOn(Math, 'random').mockReturnValue(0.2);
		expect(await t.dig()).toMatchObject({ treasureId: null, rewards: [] });
		expect(await t.gold()).toBe(balance);
		expect(await t.statuses()).toContain(broken);
		random.mockRestore();
		await t.start();
		await t.repair(link);
		expect(await t.gold()).toBe(balance - 100);
		expect(await t.statuses()).toContain(fixed);
	}
});
it('pays nothing even if the enhanced shovel survives at the forge', async () => {
	const t = await setup(S.ENHANCED_SHOVEL, 100);
	vi.spyOn(Math, 'random').mockReturnValue(0.9);
	expect((await t.dig()).rewards).toEqual([]);
	expect(await t.gold()).toBe(100);
	expect(await t.statuses()).toContain(S.ENHANCED_SHOVEL);
});
it.each([PlaceEnum.PENTES_DE_BASALTE, PlaceEnum.FOUTAINE_DE_JOUVENCE])(
	'preserves treasure at %i and pays ordinary gold after it is claimed',
	async placeId => {
		const { id: userId } = await createTestUser({ withTutorial: false });
		const { id } = await createTestDinoz({ userId, placeId });
		await prisma.dinozStatus.create({ data: { dinozId: id, statusId: S.ENHANCED_SHOVEL } });
		vi.spyOn(Math, 'random').mockReturnValue(0.5);
		const treasure = await digWithDinoz(userId, id);
		expect(treasure.rewards).toEqual([
			{ type: 'status', statusId: placeId === PlaceEnum.PENTES_DE_BASALTE ? S.BASALT_SHARD : S.PURE_WATER }
		]);
		expect((await digWithDinoz(userId, id)).rewards).toEqual([{ type: 'gold', amount: 500 }]);
	}
);
