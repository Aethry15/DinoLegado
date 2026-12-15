import { describe, expect, it } from 'vitest';

import { clampPan, zoomAt } from '../../src/utils/panZoom';

const view = { width: 350, height: 350 };

describe('moving the battle board on a phone', () => {
	it('moves freely in both directions but never past the edges', () => {
		expect(clampPan({ x: -100, y: -200, scale: 1 }, view, 680)).toEqual({ x: -100, y: -200, scale: 1 });
		expect(clampPan({ x: 40, y: -900, scale: 1 }, view, 680)).toEqual({ x: 0, y: -330, scale: 1 });
	});

	it('lets the heads over the top edge be seen', () => {
		expect(clampPan({ x: 0, y: 99, scale: 0.5 }, { width: 300, height: 300 }, 680, 24).y).toBe(12);
	});

	it('centres a board smaller than its view', () => {
		expect(clampPan({ x: -30, y: 90, scale: 0.5 }, view, 680)).toEqual({ x: 5, y: 5, scale: 0.5 });
	});

	it('keeps the point between the two fingers in place while zooming', () => {
		const before = { x: -100, y: -60, scale: 1 };
		const after = zoomAt(before, 1.5, 120, 80);
		const point = (s: typeof before) => [(120 - s.x) / s.scale, (80 - s.y) / s.scale];
		expect(point(after)[0]).toBeCloseTo(point(before)[0]);
		expect(point(after)[1]).toBeCloseTo(point(before)[1]);
	});
});
