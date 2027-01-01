import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';

import { prisma } from '../../prisma.js';
import { MESSAGING_UNLOCK_REWARD_ID } from '../../utils/messaging/constants.js';

/** Why this player cannot use the messaging, or null if they can. */
async function findMessagingRefusal(userId: string): Promise<string | null> {
	const [reward, user] = await Promise.all([
		prisma.userRewards.findFirst({
			where: {
				userId,
				rewardId: MESSAGING_UNLOCK_REWARD_ID
			},
			select: { id: true }
		}),
		prisma.user.findUnique({
			where: { id: userId },
			select: { mutedUntil: true }
		})
	]);

	if (!reward) {
		return 'Messaging is locked for this user';
	}

	if (user?.mutedUntil && user.mutedUntil > new Date()) {
		return 'Account is muted';
	}

	return null;
}

export async function hasMessagingAccess(userId: string): Promise<boolean> {
	return (await findMessagingRefusal(userId)) === null;
}

export async function assertMessagingAccess(userId: string) {
	const refusal = await findMessagingRefusal(userId);

	if (refusal) {
		throw new ExpectedError(refusal);
	}
}
