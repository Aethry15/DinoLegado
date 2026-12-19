import { Action, actionList } from '@dinorpg/core/models/dinoz/dinozActions.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { pepperMissions } from '@dinorpg/core/models/missions/data/pepper.missions.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import { describe, expect, it, vi } from 'vitest';

import gameConfig from '../../src/config/game.config.js';
import { getAvailableActions } from '../../src/Dinoz/Service/getDinozActions.service.js';

vi.mock('../../src/Dialog/Service/dialog.service.js', () => ({
	listAvailableDialogs: vi.fn().mockResolvedValue([])
}));

vi.mock('../../src/prisma.js', () => ({
	prisma: {
		mtDungeonRun: {
			findFirst: vi.fn().mockResolvedValue(null)
		},
		dinozConcentration: {
			findUnique: vi.fn().mockResolvedValue(null)
		},
		devourerControl: {
			findFirst: vi.fn().mockResolvedValue(null),
			findUnique: vi.fn().mockResolvedValue(null)
		},
		dinoz: {
			findMany: vi.fn().mockResolvedValue([])
		},
		user: {
			findUnique: vi.fn().mockResolvedValue(null)
		},
		secret: {
			findFirst: vi.fn().mockResolvedValue({ value: String(PlaceEnum.NOWHERE) })
		}
	}
}));

describe('getAvailableActions - follower actions ordering', () => {
	it('places follower gather actions after leader actions', async () => {
		const follower: any = {
			id: 2,
			name: 'FollowerDinoz',
			placeId: PlaceEnum.FOUTAINE_DE_JOUVENCE,
			leaderId: 1,
			state: null,
			life: 50,
			maxLife: 100,
			level: 5,
			remaining: 1,
			fight: true,
			gather: true,
			nbrUpFire: 1,
			nbrUpWood: 1,
			nbrUpWater: 1,
			nbrUpLightning: 1,
			nbrUpAir: 1,
			raceId: 1,
			skills: [{ skillId: Skill.CUEILLETTE, state: 'unlocked' }],
			status: [],
			items: [],
			missions: [],
			followers: []
		};

		const leader: any = {
			id: 1,
			userId: 'user-1',
			placeId: PlaceEnum.FOUTAINE_DE_JOUVENCE,
			leaderId: null,
			state: null,
			life: 100,
			maxLife: 100,
			experience: 10,
			level: 5,
			remaining: 1,
			fight: true,
			gather: false,
			nbrUpFire: 1,
			nbrUpWood: 1,
			nbrUpWater: 1,
			nbrUpLightning: 1,
			nbrUpAir: 1,
			raceId: 1,
			skills: [],
			status: [],
			items: [],
			missions: [],
			followers: [follower]
		};

		const user: any = {
			id: 'user-1',
			name: 'Master',
			gold: 1000,
			isAdmin: false,
			items: [],
			rewards: [],
			ingredients: [],
			scenarios: [],
			ranking: { dinozCount: 2, points: 42 },
			tracking: [],
			gvars: [],
			sessionTags: [],
			epics: [],
			flags: [],
			dinoz: [leader, follower]
		};

		const actions = await getAvailableActions(
			leader,
			user,
			{},
			{
				itinerantPlaceId: PlaceEnum.NOWHERE,
				followableDinozCandidates: []
			}
		);

		// Follower gather action should exist
		const followerGatherAction = actions.find(a => a.forDinoz === 2);
		expect(followerGatherAction).toBeDefined();

		// Leader's own actions (FIGHT, DISBAND, etc.) should come before follower action
		const followerActionIndex = actions.findIndex(a => a.forDinoz === 2);
		const fightIndex = actions.findIndex(a => a.name === actionList[Action.FIGHT].name);
		const disbandIndex = actions.findIndex(a => a.name === actionList[Action.DISBAND].name);

		expect(fightIndex).toBeGreaterThanOrEqual(0);
		expect(disbandIndex).toBeGreaterThanOrEqual(0);
		expect(followerActionIndex).toBeGreaterThan(fightIndex);
		expect(followerActionIndex).toBeGreaterThan(disbandIndex);
		expect(followerActionIndex).toBe(actions.length - 1);
	});

	function missionParty() {
		const follower: any = {
			id: 2,
			name: 'FollowerDinoz',
			placeId: PlaceEnum.PORT_DE_PRECHE,
			leaderId: 1,
			state: null,
			life: 50,
			maxLife: 100,
			level: 5,
			remaining: 1,
			fight: true,
			gather: true,
			nbrUpFire: 1,
			nbrUpWood: 1,
			nbrUpWater: 1,
			nbrUpLightning: 1,
			nbrUpAir: 1,
			raceId: 1,
			skills: [{ skillId: Skill.APPRENTI_PECHEUR, state: 'unlocked' }],
			status: [],
			items: [],
			missions: [
				{
					id: 10,
					missionKey: 'fish',
					progression: 1, // TALK goal at PORT_DE_PRECHE
					tracking: 0,
					isCompleted: false
				}
			],
			followers: []
		};

		const leader: any = {
			id: 1,
			userId: 'user-1',
			placeId: PlaceEnum.PORT_DE_PRECHE,
			leaderId: null,
			state: null,
			life: 100,
			maxLife: 100,
			experience: 10,
			level: 5,
			remaining: 1,
			fight: true,
			gather: false,
			nbrUpFire: 1,
			nbrUpWood: 1,
			nbrUpWater: 1,
			nbrUpLightning: 1,
			nbrUpAir: 1,
			raceId: 1,
			skills: [],
			status: [],
			items: [],
			missions: [],
			followers: [follower]
		};

		const user: any = {
			id: 'user-1',
			name: 'Master',
			gold: 1000,
			isAdmin: false,
			items: [],
			rewards: [],
			ingredients: [],
			scenarios: [],
			ranking: { dinozCount: 2, points: 42 },
			tracking: [],
			gvars: [],
			sessionTags: [],
			epics: [],
			flags: [],
			dinoz: [leader, follower]
		};

		return { leader, user, follower };
	}
	it.each([0, 2, 4])('offers Pepper combat %i for the follower even without a leader mission', async progression => {
		const { leader, user, follower } = missionParty();
		const goal = pepperMissions[0].goals[progression];
		if (goal.type !== 'FIGHT_ACTION') throw Error();
		leader.placeId = follower.placeId = goal.fightAction.place;
		follower.missions[0].missionKey = 'mcapt1';
		follower.missions[0].progression = progression;
		const old = gameConfig.world.activeFeatures;
		const actions = () =>
			getAvailableActions(leader, user, {}, { itinerantPlaceId: PlaceEnum.NOWHERE, followableDinozCandidates: [] });
		try {
			gameConfig.world.activeFeatures = [...old, 'monisl'];
			expect(await actions()).toContainEqual(expect.objectContaining({ forDinoz: 2, label: goal.fightAction.nameKey }));
			gameConfig.world.activeFeatures = old.filter(key => key !== 'monisl');
			expect((await actions()).some(a => a.label === goal.fightAction.nameKey)).toBe(false);
		} finally {
			gameConfig.world.activeFeatures = old;
		}
	});
	it.each([
		['mcapt2', 2],
		['mcapt3', 3],
		['mcapt3', 5],
		['mcapt4', 4]
	] as const)('offers the follower %s fight %i on the leader', async (missionKey, progression) => {
		const { leader, user, follower } = missionParty();
		const goal = pepperMissions.find(m => m.key === missionKey)!.goals[progression];
		if (goal.type !== 'FIGHT_ACTION') throw Error();
		leader.placeId = follower.placeId = goal.fightAction.place;
		follower.missions[0].missionKey = missionKey;
		follower.missions[0].progression = progression;
		const old = gameConfig.world.activeFeatures;
		try {
			gameConfig.world.activeFeatures = [...old, 'monisl'];
			const actions = await getAvailableActions(
				leader,
				user,
				{},
				{ itinerantPlaceId: PlaceEnum.NOWHERE, followableDinozCandidates: [] }
			);
			expect(actions).toContainEqual(expect.objectContaining({ forDinoz: 2, label: goal.fightAction.nameKey }));
		} finally {
			gameConfig.world.activeFeatures = old;
		}
	});
	it('shows a single Pepper action button when the leader is at the same step', async () => {
		const { leader, user, follower } = missionParty();
		const goal = pepperMissions[1].goals[3];
		if (goal.type !== 'ACTION') throw Error();
		leader.placeId = follower.placeId = goal.place;
		follower.missions[0].missionKey = 'mcapt2';
		follower.missions[0].progression = 3;
		leader.missions = [{ ...follower.missions[0], id: 900, dinozId: leader.id }];
		const old = gameConfig.world.activeFeatures;
		try {
			gameConfig.world.activeFeatures = [...old, 'monisl'];
			const actions = await getAvailableActions(
				leader,
				user,
				{},
				{ itinerantPlaceId: PlaceEnum.NOWHERE, followableDinozCandidates: [] }
			);
			const buttons = actions.filter(a => a.label === goal.nameKey);
			expect(buttons).toHaveLength(1);
			expect(buttons[0].forDinoz).toBeUndefined();
		} finally {
			gameConfig.world.activeFeatures = old;
		}
	});
	it('shows a single Pepper fight button when the leader is at the same step', async () => {
		const { leader, user, follower } = missionParty();
		const goal = pepperMissions[1].goals[2];
		if (goal.type !== 'FIGHT_ACTION') throw Error();
		leader.placeId = follower.placeId = goal.fightAction.place;
		follower.missions[0].missionKey = 'mcapt2';
		follower.missions[0].progression = 2;
		leader.missions = [{ ...follower.missions[0], id: 900, dinozId: leader.id }] as typeof leader.missions;
		const old = gameConfig.world.activeFeatures;
		try {
			gameConfig.world.activeFeatures = [...old, 'monisl'];
			const actions = await getAvailableActions(
				leader,
				user,
				{},
				{ itinerantPlaceId: PlaceEnum.NOWHERE, followableDinozCandidates: [] }
			);
			const fights = actions.filter(a => a.label === goal.fightAction.nameKey);
			expect(fights).toHaveLength(1);
			expect(fights[0].forDinoz).toBeUndefined();
		} finally {
			gameConfig.world.activeFeatures = old;
		}
	});
	it('places follower mission actions after leader actions and before follower gather actions', async () => {
		const { leader, user } = missionParty();
		const actions = await getAvailableActions(
			leader,
			user,
			{},
			{
				itinerantPlaceId: PlaceEnum.NOWHERE,
				followableDinozCandidates: []
			}
		);

		const followerActions = actions.filter(a => a.forDinoz === 2);
		expect(followerActions.length).toBeGreaterThanOrEqual(1);

		const missionAction = followerActions.find(a => a.name === actionList[Action.MISSION].name);
		expect(missionAction).toBeDefined();
		expect(missionAction?.forDinoz).toBe(2);

		const leaderFightIndex = actions.findIndex(a => a.name === actionList[Action.FIGHT].name && !a.forDinoz);
		const followerMissionIndex = actions.findIndex(a => a.name === actionList[Action.MISSION].name && a.forDinoz === 2);
		expect(followerMissionIndex).toBeGreaterThan(leaderFightIndex);
	});
});
