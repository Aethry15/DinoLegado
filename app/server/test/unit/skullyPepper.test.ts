import { expect, it, vi } from 'vitest';
import { dialogDefinitions } from '../../../../packages/core/src/models/dialogs/data/index.js';
import type { DialogDefinition } from '../../../../packages/core/src/models/dialogs/dialog.js';
import { applyDialogPhaseEffects } from '../../src/Dialog/Controller/dialog.effects.js';
import { checkDialogCondition } from '../../src/utils/conditions/checkDialogCondition.js';

const dialogs: DialogDefinition[] = dialogDefinitions.filter(d => d.pnj.gfx === 'skully');
function setup(life: number, memory: boolean, done: boolean) {
	const context = {
		user: { id: 'u', items: new Map([[110, 4]]), scenarios: new Map([['star', { progression: 5 }]]) },
		dinoz: {
			id: 42,
			life,
			itemIds: new Set([11]),
			statusIds: new Set(memory ? [57] : []),
			completedMissionKeys: new Set(done ? ['skuend'] : [])
		}
	};
	const visible = () => dialogs.filter(d => checkDialogCondition(d.cond, context as never));
	const tx = {
		dinozItems: {
			findFirst: vi.fn().mockResolvedValue({ id: 34 }),
			deleteMany: vi.fn().mockResolvedValue({ count: 1 })
		},
		userItems: { upsert: vi.fn() },
		userScenario: { upsert: vi.fn() }
	};
	const run = (dialog: DialogDefinition, id: string) =>
		applyDialogPhaseEffects(
			tx as never,
			{ dialog, context, phase: { special: [], effects: [], ...dialog.phases[id] } } as never
		);
	return { context, visible, run, tx };
}
it.each([
	[5, false, false, 'skully_intro'],
	[50, true, false, 'skully_missions'],
	[50, true, true, 'skully_end'],
	[50, false, false, 'starquest_skully'],
	[5, false, true, 'skully_end']
] as const)('offers a single trade at life %i memory %s final %s', async (life, memory, done, id) => {
	const { context, visible, run, tx } = setup(life, memory, done);
	expect(visible().map(d => d.id)).toEqual([id]);
	const [d] = visible();
	const path = id === 'starquest_skully' ? ['ok', 'star'] : ['showPepper', 'pepperOk', 'pepperStar'];
	let phase = 'begin';
	for (const key of path) {
		await run(d, phase);
		expect(tx.dinozItems.deleteMany).not.toHaveBeenCalled();
		expect(d.phases[phase].next).toContain(key);
		expect(checkDialogCondition(d.links[key].cond, context as never)).toBe(true);
		phase = d.links[key].target ?? key;
	}
	await run(d, phase);
	expect(tx.dinozItems.deleteMany).toHaveBeenCalledWith({
		where: { id: 34, itemId: 11, dinozId: 42, dinoz: { userId: 'u', placeId: d.place } }
	});
	expect(context.user.items.get(110)).toBe(5);
	expect(tx.userScenario.upsert.mock.calls[0][0].update.progression).toBe(6);
	context.user.scenarios.set('star', { progression: 6 });
	await expect(run(d, phase)).rejects.toThrow();
	expect(tx.userItems.upsert).toHaveBeenCalledTimes(1);
	expect(tx.dinozItems.deleteMany).toHaveBeenCalledTimes(1);
});
it('preserves missions without a pepper and refuses a stale exchange', async () => {
	const { context, visible, tx, run } = setup(50, true, false);
	context.dinoz.itemIds.clear();
	const [d] = visible();
	expect(d.phases.begin.next).toContain('missions');
	expect(checkDialogCondition(d.links.showPepper.cond, context as never)).toBe(false);
	tx.dinozItems.findFirst.mockResolvedValue(null);
	await expect(run(d, 'pepperStar')).rejects.toThrow();
	expect(tx.userItems.upsert).not.toHaveBeenCalled();
	expect(tx.userScenario.upsert).not.toHaveBeenCalled();
});
