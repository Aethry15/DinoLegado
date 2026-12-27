import { MissionDefinition } from '@dinorpg/core/models/missions/mission.js';
import type { MissionGoal } from '@dinorpg/core/models/missions/missionGoal.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';

const unsupportedGoalTypes = new Set<MissionGoal['type']>(['COMPLETE_GROUP', 'REQUIRE_EFFECT', 'BRANCH']);

export function validateMissionDefinition(mission: MissionDefinition) {
	if (!mission.key) {
		throw new ExpectedError('Mission key is required');
	}
	if (!mission.group) {
		throw new ExpectedError(`Mission "${mission.key}" has no group`);
	}
	if (!mission.goals.length) {
		throw new ExpectedError(`Mission "${mission.key}" has no goals`);
	}
	// Pepper's fourth mission ends in an intentional narrative failure.
	if (!mission.rewards.length && mission.key !== 'mcapt4') {
		throw new ExpectedError(`Mission "${mission.key}" has no rewards`);
	}
	for (const goal of mission.goals) {
		if (goal.type === 'TALK' && !goal.npcKey) {
			throw new ExpectedError(`Mission "${mission.key}" has TALK goal without npcKey`);
		}
		if (goal.type === 'ACTION' && !goal.actionKey) {
			throw new ExpectedError(`Mission "${mission.key}" has ACTION goal without actionKey`);
		}
		if (goal.type === 'KILL' && goal.kill.count <= 0) {
			throw new ExpectedError(`Mission "${mission.key}" has invalid KILL count`);
		}
		if (goal.type === 'FIGHT_ACTION' && !goal.fightAction.actionKey) {
			throw new ExpectedError(`Mission "${mission.key}" has FIGHT_ACTION goal without actionKey`);
		}
		if (goal.type === 'USE_ITEM' && goal.quantity <= 0) {
			throw new ExpectedError(`Mission "${mission.key}" has invalid USE_ITEM quantity`);
		}
		if (goal.type === 'USE_INGREDIENT' && goal.quantity <= 0) {
			throw new ExpectedError(`Mission "${mission.key}" has invalid USE_INGREDIENT quantity`);
		}
		if (goal.type === 'USE_MONEY' && goal.quantity <= 0) {
			throw new ExpectedError(`Mission "${mission.key}" has invalid USE_MONEY quantity`);
		}
		// Digging runs outside the transaction that holds the player's gameplay lock, and the rewards of a finished
		// mission may take that lock: a dig is never the last step.
		if (goal.type === 'DIG' && goal === mission.goals.at(-1)) {
			throw new ExpectedError(`Mission "${mission.key}" cannot end with a DIG goal`);
		}
		if (unsupportedGoalTypes.has(goal.type)) {
			throw new ExpectedError(`Mission "${mission.key}" uses unsupported goal type "${goal.type}"`);
		}
	}
}
