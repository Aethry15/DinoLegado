import { FighterType } from '@dinorpg/core/models/fight/fighterType.js';
import { pepperMissions } from '@dinorpg/core/models/missions/data/pepper.missions.js';
import { beforeEach, expect, it, vi } from 'vitest';

import { getDinozFightDataRequest } from '../../src/Dinoz/Controller/getDinozFight.controller.js';
import { generateMonsterList, rewardSpecialFightVsMonstersTx } from '../../src/Fight/Service/fight.service.js';
import { startMissionInteraction } from '../../src/Mission/Controller/missionInteract.controller.js';

vi.mock('../../src/Mission/Controller/pepperMission.access.js', () => ({
	assertPepperAccess: vi.fn(),
	readPepperAccess: async () => ({ presented: true })
}));
vi.mock('../../src/Dinoz/Controller/getDinozFight.controller.js', () => ({ getDinozFightDataRequest: vi.fn() }));
vi.mock('../../src/Fight/Service/fight.service.js', () => ({
	generateMonsterList: vi.fn(async () => []),
	calculateFightVsMonsters: vi.fn(),
	rewardSpecialFightVsMonstersTx: vi.fn()
}));
vi.mock('../../src/prisma.js', () => ({ prisma: {} }));
beforeEach(() => vi.resetAllMocks());
function setup(progression: number, selected = 2, win = true, missionIndex = 0) {
	const definition = pepperMissions[missionIndex];
	const goal = definition.goals[progression];
	if (goal.type !== 'FIGHT_ACTION') throw Error();
	const placeId = goal.fightAction.place;
	const team = [1, 2, 3].map(id => ({ id, leaderId: id === 1 ? null : 1, state: null, life: 50, placeId }));
	const fighters = team.map(d => ({ id: d.id, attacker: true, type: FighterType.DINOZ }));
	const missions = team.map(d => ({
		id: 100 + d.id,
		missionKey: definition.key,
		progression,
		tracking: 0,
		dinoz: { placeId }
	}));
	const tx = {
		dinoz: { findFirst: vi.fn(async () => team.find(d => d.id === selected)) },
		dinozMissions: {
			findFirst: vi.fn(async ({ where }: { where: { dinozId: number } }) =>
				missions.find(m => m.id === 100 + where.dinozId)
			),
			updateMany: vi.fn(async () => ({ count: 1 }))
		},
		pepperMissionReceipt: { findUnique: vi.fn(), createMany: vi.fn(async () => ({ count: 1 })) }
	};
	vi.mocked(getDinozFightDataRequest).mockResolvedValue({ dinoz: team } as never);
	vi.mocked(rewardSpecialFightVsMonstersTx).mockResolvedValue({ result: win, fighters } as never);
	return {
		tx,
		team,
		fighters,
		missions,
		start: () => startMissionInteraction('u', selected, false, tx as never, 'op')
	};
}
it.each([0, 2, 4])('runs Pepper training step %i from the follower with the real party', async progression => {
	const { tx, team, start } = setup(progression);
	const response = await start();
	expect(getDinozFightDataRequest).toHaveBeenCalledWith(1, 'u', tx);
	expect(vi.mocked(rewardSpecialFightVsMonstersTx).mock.calls[0][1]).toEqual(team);
	if (progression === 4) expect(vi.mocked(rewardSpecialFightVsMonstersTx).mock.calls[0][2]).toHaveLength(4);
	else expect(generateMonsterList).toHaveBeenCalledWith(team, team[1].placeId, 2, undefined, tx);
	expect(tx.dinozMissions.updateMany).toHaveBeenCalledWith(
		expect.objectContaining({
			where: { id: 102, progression, isCompleted: false },
			data: expect.objectContaining({ progression: progression + 1 })
		})
	);
	const receipt = tx.pepperMissionReceipt.createMany.mock.calls[0] as unknown as [{ data: unknown[] }];
	tx.pepperMissionReceipt.findUnique.mockResolvedValue(receipt[0].data[0]);
	expect(await start()).toEqual(response);
	expect(rewardSpecialFightVsMonstersTx).toHaveBeenCalledTimes(1);
	expect(tx.dinozMissions.updateMany).toHaveBeenCalledTimes(3);
	for (const id of [101, 102, 103])
		expect(tx.dinozMissions.updateMany).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { id, progression, isCompleted: false },
				data: expect.objectContaining({ progression: progression + 1 })
			})
		);
});
it('keeps leader fights working', async () => {
	const { start } = setup(0, 1);
	expect(await start()).toMatchObject({ mode: 'fight' });
});
it('does not advance after defeat', async () => {
	const { start, tx } = setup(0, 2, false);
	await start();
	expect(tx.dinozMissions.updateMany).not.toHaveBeenCalled();
});
it.each(['absent', 'dead', 'away'])('rejects a party with a leader who is %s', async problem => {
	const { start, team } = setup(0);
	if (problem === 'absent') team.shift();
	if (problem === 'dead') team[0].life = 0;
	if (problem === 'away') team[0].placeId = 1;
	await expect(start()).rejects.toThrow();
	expect(rewardSpecialFightVsMonstersTx).not.toHaveBeenCalled();
});

it.each(['stage', 'mission', 'absent', 'clone', 'enemy', 'noMission'])(
	'excludes an ineligible party member: %s',
	async reason => {
		const { tx, fighters, missions, start } = setup(0, 1);
		if (reason === 'stage') missions[2].progression = 2;
		if (reason === 'mission') missions[2].missionKey = 'mcapt2';
		if (reason === 'absent') fighters.pop();
		if (reason === 'clone') fighters[2].type = FighterType.CLONE;
		if (reason === 'enemy') fighters[2].attacker = false;
		if (reason === 'noMission') missions.pop();
		fighters.push({ ...fighters[1] });
		await start();
		expect(tx.dinozMissions.updateMany).toHaveBeenCalledTimes(2);
		for (const id of [101, 102])
			expect(tx.dinozMissions.updateMany).toHaveBeenCalledWith(
				expect.objectContaining({ where: { id, progression: 0, isCompleted: false } })
			);
	}
);

// Missions 2 to 4: «Levantar campo de minas» (mcapt2), «Matar los Moskits» (mcapt3) and Mr. Gupi's fights (mcapt4).
const laterFights = [1, 2, 3].flatMap(missionIndex =>
	pepperMissions[missionIndex].goals.flatMap((goal, progression) =>
		// The last fight completes the mission (rewards are checked against the database).
		goal.type === 'FIGHT_ACTION' && progression < pepperMissions[missionIndex].goals.length - 1
			? [[pepperMissions[missionIndex].key, progression, missionIndex] as const]
			: []
	)
);
it.each(laterFights)(
	'runs %s fight %i from a follower with the whole group',
	async (_key, progression, missionIndex) => {
		const { tx, team, start } = setup(progression, 2, true, missionIndex);
		await start();
		expect(getDinozFightDataRequest).toHaveBeenCalledWith(1, 'u', tx);
		expect(vi.mocked(rewardSpecialFightVsMonstersTx).mock.calls[0][1]).toEqual(team);
		for (const id of [101, 102, 103])
			expect(tx.dinozMissions.updateMany).toHaveBeenCalledWith(
				expect.objectContaining({
					where: { id, progression, isCompleted: false },
					data: expect.objectContaining({ progression: progression + 1 })
				})
			);
	}
);
