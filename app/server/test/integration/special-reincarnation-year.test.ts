import { beforeEach, expect, it, vi } from 'vitest';

import {
	refundSpecialReincarnations,
	SPECIAL_REINCARNATION_YEAR_JOB_KEY,
	specialReincarnationYearJob
} from '../../src/Dinoz/Service/specialReincarnationYear.service.js';
import { ensureJobsExist } from '../../src/jobs/ensureJobs.js';
import { prisma } from '../../src/prisma.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

beforeEach(cleanDatabase);

const account = async (used: number, year = 2026) => {
	const { id } = await createTestUser();
	await prisma.user.update({
		where: { id },
		data: { keepSeedReincarnationCount: used, specialReincarnationYear: year }
	});
	return id;
};
const usedBy = async (id: string) =>
	(await prisma.user.findUniqueOrThrow({ where: { id } })).keepSeedReincarnationCount;

it('takes two uses off every account on January 1st, only once a year and never below zero', async () => {
	const ids = [await account(8), await account(10), await account(1), await account(0), await account(13)];
	const used = () => Promise.all(ids.map(usedBy));

	expect(await refundSpecialReincarnations(new Date('2026-12-31T23:59:59.999Z'))).toBe(0);
	expect(await used()).toEqual([8, 10, 1, 0, 13]);

	expect(await refundSpecialReincarnations(new Date('2027-01-01T00:00:00Z'))).toBe(5);
	expect(await used()).toEqual([6, 8, 0, 0, 11]);

	expect(await refundSpecialReincarnations(new Date('2027-01-01T00:01:00Z'))).toBe(0);
	expect(await refundSpecialReincarnations(new Date('2027-12-31T23:59:59Z'))).toBe(0);
	expect(await used()).toEqual([6, 8, 0, 0, 11]);

	await refundSpecialReincarnations(new Date('2028-01-01T00:00:00Z'));
	expect(await used()).toEqual([4, 6, 0, 0, 9]);
});

it('does not take the uses off twice when two servers run it at once', async () => {
	const id = await account(8);
	const at = new Date('2027-01-01T00:00:00Z');
	await Promise.all([refundSpecialReincarnations(at), refundSpecialReincarnations(at)]);
	expect(await usedBy(id)).toBe(6);
});

it('makes up for a January 1st the server missed', async () => {
	const id = await account(8);
	await refundSpecialReincarnations(new Date('2028-03-10T12:00:00Z'));
	expect(await usedBy(id)).toBe(4);
});

it('starts a new account in its own year, with nothing to take off yet', async () => {
	const { id } = await createTestUser();
	const user = await prisma.user.findUniqueOrThrow({ where: { id } });
	expect(user.specialReincarnationYear).toBe(new Date().getUTCFullYear());
});

it('is due as soon as it is installed and then waits for the next January 1st', async () => {
	await ensureJobsExist();
	const where = { key: SPECIAL_REINCARNATION_YEAR_JOB_KEY };
	const job = await prisma.jobDefinition.findUniqueOrThrow({ where });
	expect(job).toMatchObject({ enabled: true, type: 'INTERVAL', intervalMs: 60_000 });
	expect(job.nextRunAt!.getTime()).toBeLessThanOrEqual(Date.now());

	const { nextRunAt } = await specialReincarnationYearJob({ info: vi.fn() });
	expect(nextRunAt).toEqual(new Date(Date.UTC(new Date().getUTCFullYear() + 1, 0, 1)));

	// Restarting the server keeps that date.
	await prisma.jobDefinition.update({ where, data: { nextRunAt } });
	await ensureJobsExist();
	expect((await prisma.jobDefinition.findUniqueOrThrow({ where })).nextRunAt).toEqual(nextRunAt);
});
