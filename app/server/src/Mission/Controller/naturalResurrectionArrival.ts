import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { missionList } from '@dinorpg/core/models/missions/data/index.js';
import { isPepperMission } from '@dinorpg/core/models/missions/data/pepper.missions.js';

import type { Prisma } from '../../../../prisma/index.js';

// A natural resurrection counts as arrival, never as an interaction or a fight.
// Include only intermediate steps whose next objective is in Dinoville too.
export const resurrectionArrivals = missionList.flatMap(mission =>
	mission.goals.flatMap((goal, progression) => {
		if (goal.type !== 'AT' || goal.place !== PlaceEnum.DINOVILLE || isPepperMission(mission.key)) return [];
		const next = mission.goals[progression + 1];
		const place =
			next?.type === 'KILL'
				? next.kill.place
				: next?.type === 'FIGHT_ACTION'
					? next.fightAction.place
					: next?.type === 'TALK' || next?.type === 'ACTION'
						? next.place
						: null;
		return place === PlaceEnum.DINOVILLE ? [{ missionKey: mission.key, progression }] : [];
	})
);

export async function recordResurrectionArrival(tx: Prisma.TransactionClient, dinozId: number) {
	return tx.dinozMissions.updateMany({
		where: { dinozId, isCompleted: false, tracking: 0, OR: resurrectionArrivals },
		data: { progression: { increment: 1 } }
	});
}
