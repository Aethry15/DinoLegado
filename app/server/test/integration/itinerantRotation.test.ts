import { expect, it, vi } from 'vitest';

import { itinerantMerchantMoveJob, pickItinerantPlace } from '../../src/jobs/handlers/itinerantMerchantMove.js';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';

it('gives Ashpuk one percent and each other eligible destination the same weight', () => {
	const counts = new Map<number, number>();
	for (let r = 0; r < 100; r++)
		for (let i = 0; i < 18; i++) {
			const place = pickItinerantPlace(45, max => {
				expect([100, 18]).toContain(max);
				return max === 100 ? r : i;
			});
			counts.set(place.placeId, (counts.get(place.placeId) ?? 0) + 1);
		}
	expect(counts.size).toBe(19);
	expect(counts.get(45)).toBe(18);
	counts.delete(45);
	expect([...counts.values()]).toEqual(Array(18).fill(99));
	expect(pickItinerantPlace(-1, () => 0).itinerant).toBe(true);
});

it('rotates once per UTC Monday, including concurrent runs and retries after failure', async () => {
	await cleanDatabase();
	const log = { info: vi.fn() };
	const monday = new Date('2027-01-04T00:00:00Z');
	await itinerantMerchantMoveJob(log, new Date('2027-01-03T23:59:59Z'));
	await expect(itinerantMerchantMoveJob(log, monday)).rejects.toMatchObject({ code: 'P2025' });
	await prisma.secret.create({ data: { key: 'itinerant', value: '45' } });
	await Promise.all([itinerantMerchantMoveJob(log, monday), itinerantMerchantMoveJob(log, monday)]);
	await itinerantMerchantMoveJob(log, new Date('2027-01-04T23:59:59Z'));
	expect(log.info).toHaveBeenCalledTimes(1);
	await itinerantMerchantMoveJob(log, new Date('2027-01-11T00:00:00Z'));
	expect(log.info).toHaveBeenCalledTimes(2);
});
