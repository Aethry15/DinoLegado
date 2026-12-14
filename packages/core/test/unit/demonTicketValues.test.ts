import { describe, expect, it } from 'vitest';

import {
	DEMON_TICKET_ESTIMATED_LEVELS,
	DEMON_TICKET_VALUES,
	demonTicketValue
} from '../../src/models/shop/demonTicketValues.js';

describe('DinoLegado demon ticket valuation', () => {
	it('covers all 80 levels in strictly increasing integer values below the ticket cap', () => {
		expect(DEMON_TICKET_VALUES).toHaveLength(80);
		for (let level = 1; level <= 80; level++) {
			const value = demonTicketValue(level)!;
			expect(Number.isInteger(value)).toBe(true);
			expect(value).toBeLessThan(8000);
			expect(value).toBeGreaterThan(demonTicketValue(level - 1) ?? 0);
		}
	});
	it('preserves documented anchors and identifies design estimates', () => {
		for (const [level, value] of [
			[1, 1],
			[10, 14],
			[30, 120],
			[50, 608],
			[54, 830],
			[60, 1320],
			[64, 1795],
			[70, 2842],
			[80, 6113]
		]) {
			expect(demonTicketValue(level)).toBe(value);
		}
		expect(DEMON_TICKET_ESTIMATED_LEVELS).toHaveLength(19);
		expect(DEMON_TICKET_ESTIMATED_LEVELS).toContain(80);
		expect(DEMON_TICKET_ESTIMATED_LEVELS).not.toContain(70);
	});
	it('rejects invalid levels', () => {
		for (const value of [0, -1, 81, 2.5, NaN, Infinity]) expect(demonTicketValue(value)).toBeUndefined();
	});
});
