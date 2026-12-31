import { SPECIAL_REINCARNATION_YEARLY_REFUND } from '@dinorpg/core/models/dinoz/reincarnation.js';

import { prisma } from '../../prisma.js';

export const SPECIAL_REINCARNATION_YEAR_JOB_KEY = 'special-reincarnation-year';

/**
 * Each January 1st (UTC) gives every account some of its special reincarnations back.
 * The year already settled is kept on the account, so running it again changes nothing, and a late run still counts.
 */
export async function refundSpecialReincarnations(now = new Date()): Promise<number> {
	const year = now.getUTCFullYear();
	return prisma.$executeRaw`
		UPDATE "User"
		SET "keepSeedReincarnationCount" = GREATEST(
				0,
				"keepSeedReincarnationCount" - ${SPECIAL_REINCARNATION_YEARLY_REFUND}::integer * (${year}::integer - "specialReincarnationYear")
			),
			"specialReincarnationYear" = ${year}::integer
		WHERE "specialReincarnationYear" < ${year}::integer
	`;
}

/** Sleeps until the next January 1st; a failed run is tried again a minute later. */
export async function specialReincarnationYearJob(log: { info: Function }) {
	const now = new Date();
	const accounts = await refundSpecialReincarnations(now);
	if (accounts > 0) {
		log.info(
			{ category: 'jobs', action: 'special_reincarnations_refunded', accounts },
			'Special reincarnations refunded'
		);
	}
	return { nextRunAt: new Date(Date.UTC(now.getUTCFullYear() + 1, 0, 1)) };
}
