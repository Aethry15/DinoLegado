import type { FightStep } from '@dinorpg/core/models/fight/fightStep.js';
import { describe, expect, it } from 'vitest';

import { holdRevivedLife } from '../../src/fight/transpileFight';

const dino = { id: 1 };
const foe = { id: 2 };
const aura = { action: 'aura', fid: 1, type: 0, color: '0xFFD24A' };
const steps = (list: object[]) => list as unknown as FightStep[];

describe('holdRevivedLife', () => {
	it('keeps 1 life on the deadly hit and takes it from the revive heal', () => {
		const fight = steps([
			{ action: 'hit', fighter: foe, target: dino, damage: 30, critical: false, elements: [] },
			aura,
			{ action: 'heal', fighter: dino, hp: 20, fx: 0 }
		]);
		const out = holdRevivedLife(fight);
		expect(out[0]).toMatchObject({ action: 'hit', damage: 29 });
		expect(out[2]).toMatchObject({ action: 'heal', hp: 19 });
		// The original steps are left untouched.
		expect(fight[0]).toMatchObject({ damage: 30 });
		expect(fight[2]).toMatchObject({ hp: 20 });
	});

	it('takes the life point from a skill that hit several fighters, only for the revived one', () => {
		const fight = steps([
			{
				action: 'skillActivate',
				fid: 2,
				skill: 1,
				targets: [
					{ tid: 3, damages: 10 },
					{ tid: 1, damages: 15 }
				]
			},
			aura,
			{ action: 'heal', fighter: dino, hp: 20, fx: 0 }
		]);
		const out = holdRevivedLife(fight);
		expect(out[0]).toMatchObject({
			targets: [
				{ tid: 3, damages: 10 },
				{ tid: 1, damages: 14 }
			]
		});
		expect(out[2]).toMatchObject({ hp: 19 });
	});

	it('changes nothing without the golden aura', () => {
		const fight = steps([
			{ action: 'hit', fighter: foe, target: dino, damage: 30, critical: false, elements: [] },
			{ action: 'aura', fid: 1, type: 0, color: '0xFF0000' },
			{ action: 'heal', fighter: dino, hp: 20, fx: 0 }
		]);
		expect(holdRevivedLife(fight)).toEqual(fight);
	});
});
