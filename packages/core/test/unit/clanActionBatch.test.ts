import { describe, expect, it } from 'vitest';

import { CLAN_ACTION_BATCH, planClanActionBatch } from '../../src/models/dinoz/dinozActions.js';

/** Ten clicks in a row, the slow way: what the x10 option must reproduce. */
function clickTenTimes(start: { fight: boolean; gather: boolean; remaining: number }, contributions: number) {
	let { fight, gather, remaining } = start;
	let potions = 0;
	for (let i = 0; i < contributions; i++) {
		if (!fight) {
			// No action: the hourglass (stored actions) first, else a Potion of the Bruja Lola.
			if (remaining > 0) remaining--;
			else potions++;
			fight = true;
			gather = true;
		}
		fight = false; // the contribution uses the action
		if (remaining > 0) {
			remaining--; // useStoredAction gives the next one at once
			fight = true;
			gather = true;
		}
	}
	return { contributions, potions, fight, gather, remaining };
}

describe('planClanActionBatch (ladrillos x10)', () => {
	it('sin acción y sin acciones guardadas: 10 ladrillos cuestan 10 pociones', () => {
		expect(planClanActionBatch({ fight: false, gather: true, remaining: 0 }, CLAN_ACTION_BATCH)).toEqual({
			contributions: 10,
			potions: 10,
			fight: false,
			gather: true,
			remaining: 0
		});
	});

	it('con su acción del día: el primer ladrillo no gasta poción (9)', () => {
		expect(planClanActionBatch({ fight: true, gather: true, remaining: 0 }, 10)).toMatchObject({
			potions: 9,
			fight: false
		});
	});

	it('usa antes las acciones guardadas de la Poción x5', () => {
		expect(planClanActionBatch({ fight: true, gather: true, remaining: 4 }, 10)).toMatchObject({
			potions: 5,
			remaining: 0,
			fight: false
		});
		expect(planClanActionBatch({ fight: true, gather: true, remaining: 20 }, 10)).toMatchObject({
			potions: 0,
			remaining: 10,
			fight: true
		});
	});

	it('si faltan menos de 10 para terminar la obra, solo hace y cobra esos', () => {
		expect(planClanActionBatch({ fight: false, gather: false, remaining: 0 }, 3)).toMatchObject({
			contributions: 3,
			potions: 3
		});
	});

	it('es igual a diez clics seguidos en cualquier situación', () => {
		for (const fight of [true, false])
			for (const gather of [true, false])
				for (let remaining = 0; remaining <= 15; remaining++)
					for (let n = 1; n <= CLAN_ACTION_BATCH; n++)
						expect(planClanActionBatch({ fight, gather, remaining }, n)).toEqual(
							clickTenTimes({ fight, gather, remaining }, n)
						);
	});
});
