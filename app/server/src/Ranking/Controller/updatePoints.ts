import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';

import { prisma } from '../../prisma.js';

export async function updatePoints(userId: string, points: number, db: Pick<typeof prisma, '$executeRaw'> = prisma) {
	const changed = await db.$executeRaw`
		UPDATE "Ranking"
		SET points = points + ${points}::integer,
			average = CASE WHEN "dinozCount" > 0
				THEN floor((points::numeric + ${points}::integer) / "dinozCount" + 0.5)::integer
				ELSE 0 END
		WHERE "userId" = ${userId}::uuid
	`;
	if (changed !== 1) {
		throw new ExpectedError('Player ranking not found');
	}
}
