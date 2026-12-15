import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { missionList } from '@dinorpg/core/models/missions/data/index.js';
import { describe, expect, it, vi } from 'vitest';

import type { Prisma } from '../../../prisma/index.js';
import {
	recordResurrectionArrival,
	resurrectionArrivals
} from '../../src/Mission/Controller/naturalResurrectionArrival.js';
import { resolveCurrentMission } from '../../src/Mission/Service/missionCurrent.service.js';

describe('natural resurrection in Dinoville', () => {
	it('only records an intermediate arrival for this living Dino inside the transaction', async () => {
		const updateMany = vi.fn();
		await recordResurrectionArrival({ dinozMissions: { updateMany } } as unknown as Prisma.TransactionClient, 12);
		expect(updateMany).toHaveBeenCalledWith({
			where: { dinozId: 12, isCompleted: false, tracking: 0, OR: resurrectionArrivals },
			data: { progression: { increment: 1 } }
		});
	});
	it('keeps the fish merchant, the conversation and final validation separate', () => {
		expect(resurrectionArrivals.filter(r => r.missionKey === 'fish')).toEqual([{ missionKey: 'fish', progression: 2 }]);
		const mission = { id: 42, missionKey: 'fish', tracking: 0, progression: 3, isCompleted: false };
		expect(resolveCurrentMission([mission], PlaceEnum.DINOVILLE)?.currentGoal).toMatchObject({
			type: 'TALK',
			npcKey: 'madame_seyche',
			place: PlaceEnum.DINOVILLE
		});
	});
	it.each(resurrectionArrivals)('does not finish or repeat $missionKey at $progression', row => {
		const goals = missionList.find(mission => mission.key === row.missionKey)!.goals;
		expect(goals[row.progression]).toMatchObject({ type: 'AT', place: PlaceEnum.DINOVILLE });
		expect(['TALK', 'ACTION', 'KILL', 'FIGHT_ACTION']).toContain(goals[row.progression + 1]?.type);
		expect(resurrectionArrivals).not.toContainEqual({ ...row, progression: row.progression + 1 });
	});
});
