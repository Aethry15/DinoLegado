import { describe, expect, it } from 'vitest';

import { combatXpFactor, progressiveCombatXp } from '../../src/Fight/Service/combatProgression.js';

describe('Map combat progression', () => {
	it('raises normal XP in ten-level bands and stops after 70', () => {
		for (let level = 1; level <= 70; level++) {
			expect(progressiveCombatXp(100, level, 2, false)).toBe(200 + 10 * Math.ceil(level / 10));
		}
		expect(progressiveCombatXp(100, 71, 2, true)).toBe(200);
		expect(progressiveCombatXp(0, 65, 2, true)).toBe(0);
	});

	it('does not penalize equal or stronger enemies', () => {
		expect(combatXpFactor(65, 68)).toBe(1);
		expect(combatXpFactor(65, 65)).toBe(1);
		expect(combatXpFactor(65, 61)).toBeCloseTo(2 / 3);
		expect(combatXpFactor(65, 57)).toBe(0.5);
	});

	it('keeps shadow XP monotone and applies diminishing returns only to shadow encounters', () => {
		let previous = 0;
		for (let xp = 0; xp <= 2000; xp++) {
			const value = progressiveCombatXp(xp, 65, 2, true);
			if (value < previous || value > 400) throw Error('Invalid XP at ' + xp);
			previous = value;
		}
		expect(progressiveCombatXp(512, 65, 2, false)).toBe(1382);
		expect(progressiveCombatXp(512, 65, 2, true)).toBe(390);
	});

	it('covers the weakest pair and strongest trio in a group of three', () => {
		for (let level = 55; level <= 70; level++) {
			for (const [enemy, xp, count] of [
				[62, 55, 2],
				[68, 80, 3]
			]) {
				const share = (count * xp * combatXpFactor(level, enemy)) / 3;
				const base = progressiveCombatXp(Math.round(share * 6.4), level, 2, true);
				expect(base).toBeGreaterThanOrEqual(300);
				expect(base).toBeLessThanOrEqual(400);
			}
		}
	});
});
