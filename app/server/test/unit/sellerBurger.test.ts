import { expect, it, vi } from 'vitest';

import { dialogDefinitions } from '../../../../packages/core/src/models/dialogs/data/index.js';
import { merguezSellerDialog as dialog } from '../../../../packages/core/src/models/dialogs/data/merguezSeller.dialog.js';
import { applyDialogPhaseEffects } from '../../src/Dialog/Controller/dialog.effects.js';

function setup(stars = 1) {
	const context = {
		user: { id: 'a', items: new Map([[110, stars]]), scenarios: new Map([['star', { progression: 2 }]]) },
		dinoz: { id: 4 }
	};
	const tx = {
		dinozItems: {
			findFirst: vi.fn().mockResolvedValue({ id: 12 }),
			deleteMany: vi.fn().mockResolvedValue({ count: 1 })
		},
		userItems: { upsert: vi.fn() },
		userScenario: { upsert: vi.fn() }
	};
	const run = (id = 'burgerStar', applyEffects = true) =>
		applyDialogPhaseEffects(
			tx as never,
			{ dialog, context, phase: { special: [], effects: [], ...dialog.phases[id] }, applyEffects } as never
		);
	return { tx, run, context };
}
it('registers one seller and leaves his regular options available', () => {
	// Las conversaciones inyectadas (p. ej. la de la búsqueda del Mahamuti) solo añaden respuestas a la
	// suya: nunca salen como un vendedor aparte en el lugar.
	expect(
		dialogDefinitions
			.filter(d => d.pnj?.gfx === 'merguez' && d.place === dialog.place && !d.inject?.length)
			.map(d => d.id)
	).toEqual(['merguez_seller']);
	expect(dialogDefinitions.some(d => d.id === 'starquest_merguez_seller')).toBe(false);
	expect(dialog.phases.begin.next).toEqual(expect.arrayContaining(['showBurger', 'burgerHint', 'ah']));
});
it('keeps the equipped burger when abandoning before confirmation or reading a phase', async () => {
	const { tx, run } = setup();
	for (const phase of ['begin', 'burgerHint', 'showBurger', 'burgerOk']) await run(phase);
	await run('burgerStar', false);
	expect(tx.dinozItems.deleteMany).not.toHaveBeenCalled();
	expect(tx.userItems.upsert).not.toHaveBeenCalled();
});
it('trades one equipped burger for one star and refuses a second claim', async () => {
	const { tx, run, context } = setup();
	await run();
	expect(tx.dinozItems.deleteMany).toHaveBeenCalledWith({
		where: { id: 12, itemId: 3, dinozId: 4, dinoz: { userId: 'a', placeId: dialog.place } }
	});
	expect(context.user.items.get(110)).toBe(2);
	expect(tx.userScenario.upsert.mock.calls[0][0].update.progression).toBe(3);
	context.user.scenarios.set('star', { progression: 3 });
	await expect(run()).rejects.toThrow();
	expect(tx.dinozItems.deleteMany).toHaveBeenCalledTimes(1);
	expect(tx.userItems.upsert).toHaveBeenCalledTimes(1);
});
it.each(['removed', 'lost race', 'full'])('rejects %s without granting a star', async reason => {
	const { tx, run } = setup(reason === 'full' ? 7 : 1);
	if (reason === 'removed') tx.dinozItems.findFirst.mockResolvedValue(null);
	if (reason === 'lost race') tx.dinozItems.deleteMany.mockResolvedValue({ count: 0 });
	await expect(run()).rejects.toThrow();
	if (reason !== 'lost race') expect(tx.dinozItems.deleteMany).not.toHaveBeenCalled();
	expect(tx.userItems.upsert).not.toHaveBeenCalled();
	expect(tx.userScenario.upsert).not.toHaveBeenCalled();
});
