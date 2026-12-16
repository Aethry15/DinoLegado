import { afterEach, expect, it, vi } from 'vitest';

import { applyUnfreezeIfNeeded } from '../../src/Dinoz/Controller/getUnfreezeDinoz.controller.js';
import { getUnfreezeAt } from '../../src/utils/dinoz/canFreezeDinozAction.js';

afterEach(() => {
	vi.useRealTimers();
});

it.each([
	['2026-12-16T23:00:00Z', '2026-12-17'],
	['2026-12-16T00:00:00Z', '2026-12-17'],
	['2026-12-31T23:59:59.999Z', '2027-01-01'],
	['2028-02-29T18:00:00-05:00', '2028-03-01']
])('thaws at the next server midnight after %s', (start, day) => {
	const now = new Date(start);
	expect(getUnfreezeAt(now).toISOString()).toBe(day + 'T00:00:00.000Z');
	expect(now.getTime()).toBe(Date.parse(start));
});

it('shortens a legacy timer and releases only once at midnight', async () => {
	vi.useFakeTimers();
	const row = { id: 1, state: 'unfreezing', stateTimer: new Date('2026-12-17T23:00:00Z') };
	const updateMany = vi.fn(async ({ data }) => Object.assign(row, data));
	const tx = { dinoz: { findUnique: async () => ({ ...row }), updateMany } } as unknown as Parameters<typeof applyUnfreezeIfNeeded>[0];
	const midnight = Date.parse('2026-12-17T00:00:00Z');
	vi.setSystemTime(midnight - 1);
	expect(await applyUnfreezeIfNeeded(tx, 1)).toMatchObject({ state: 'unfreezing', stateTimer: new Date(midnight) });
	await applyUnfreezeIfNeeded(tx, 1);
	expect(updateMany).toHaveBeenCalledTimes(1);
	vi.setSystemTime(midnight);
	expect(await applyUnfreezeIfNeeded(tx, 1)).toMatchObject({ state: null, stateTimer: null });
	await applyUnfreezeIfNeeded(tx, 1);
	expect(updateMany).toHaveBeenCalledTimes(2);
});
