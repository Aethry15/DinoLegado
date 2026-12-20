import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { expect, it, vi } from 'vitest';

import type { Prisma } from '../../../prisma/index.js';
import { repairRecipeBookArrival } from '../../src/Mission/Controller/recipeBookArrival.js';
import { resolveCurrentMission } from '../../src/Mission/Service/missionCurrent.service.js';

const placeId = PlaceEnum.DINOVILLE;
const member = (id: number, progression = 2) => ({
	id,
	life: 10,
	state: null,
	placeId,
	missions: [{ id: id + 10, missionKey: 'kbook', progression, tracking: 0, isCompleted: false }]
});
const updateMany = vi.fn();
const db = { dinozMissions: { updateMany } } as unknown as Prisma.TransactionClient;

it('recovers a leader and two followers once, leaving the conversation pending', async () => {
	const team = [member(1), member(2), member(3)];
	for (const d of team)
		expect(resolveCurrentMission(d.missions, placeId)?.currentGoal).toMatchObject({ type: 'AT', place: placeId });
	expect(await repairRecipeBookArrival(db, 'owner', 1, team)).toBe(true);
	expect(updateMany).toHaveBeenCalledWith({
		where: {
			id: { in: [11, 12, 13] },
			missionKey: 'kbook',
			progression: 2,
			isCompleted: false,
			tracking: 0,
			dinoz: { userId: 'owner', placeId, life: { gt: 0 }, state: null, OR: [{ id: 1 }, { leaderId: 1 }] }
		},
		data: { progression: 3 }
	});
	for (const d of team) {
		Object.assign(d.missions[0], updateMany.mock.calls[0][0].data);
		expect(resolveCurrentMission(d.missions, placeId)?.currentGoal).toMatchObject({
			type: 'TALK',
			npcKey: 'madame_seyche',
			place: placeId
		});
	}
	expect(await repairRecipeBookArrival(db, 'owner', 1, team)).toBe(false);
	expect(updateMany).toHaveBeenCalledTimes(1);
});

it('skips unrelated stages, other locations, dead or busy Dinos and completed missions', async () => {
	const other = member(7),
		done = member(8);
	other.missions[0].missionKey = 'fish';
	done.missions[0].isCompleted = true;
	const team = [
		member(1, 0),
		member(2, 1),
		member(3, 3),
		member(4, 4),
		{ ...member(5), placeId: PlaceEnum.UNIVERSITE },
		{ ...member(6), life: 0 },
		other,
		done,
		{ ...member(9), state: 'clinic' }
	];
	expect(await repairRecipeBookArrival(db, 'owner', 1, team)).toBe(false);
	expect(updateMany).not.toHaveBeenCalled();
	await repairRecipeBookArrival(db, 'owner', 1, [...team, member(10)]);
	expect(updateMany.mock.calls[0][0].where.id.in).toEqual([20]);
});
