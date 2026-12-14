import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';

import { prisma } from '../../prisma.js';

export async function updateDinozCount(userId: string, dinozCount: number) {
	const changed = await prisma.ranking.updateMany({
		where: {
			userId
		},
		data: {
			dinozCount: { increment: dinozCount }
		}
	});

	if (changed.count !== 1) {
		throw new ExpectedError('User ranking not found');
	}
}
