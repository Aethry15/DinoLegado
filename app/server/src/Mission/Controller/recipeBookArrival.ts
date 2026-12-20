import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';

import type { Prisma } from '../../../../prisma/index.js';

type Member = {
	id: number;
	placeId: number;
	life: number;
	state: string | null;
	missions: { id: number; missionKey: string; isCompleted: boolean; progression: number; tracking: number }[];
};

// Only recover the missed arrival between collecting the book and talking to Madame Seyche.
export async function repairRecipeBookArrival(
	db: Pick<Prisma.TransactionClient, 'dinozMissions'>,
	userId: string,
	dinozId: number,
	members: Member[]
) {
	const placeId = PlaceEnum.DINOVILLE;
	const pending = { missionKey: 'kbook', progression: 2, tracking: 0, isCompleted: false };
	const ids = members.flatMap(member =>
		member.placeId === placeId && member.life > 0 && member.state === null
			? member.missions
					.filter(
						m =>
							m.missionKey === pending.missionKey &&
							m.progression === pending.progression &&
							!m.isCompleted &&
							m.tracking === 0
					)
					.map(m => m.id)
			: []
	);
	if (!ids.length) return false;
	// Recheck ownership, membership, location and step in the write itself, including concurrent refreshes.
	await db.dinozMissions.updateMany({
		where: {
			...pending,
			id: { in: ids },
			dinoz: { userId, placeId, life: { gt: 0 }, state: null, OR: [{ id: dinozId }, { leaderId: dinozId }] }
		},
		data: { progression: 3 }
	});
	return true;
}
