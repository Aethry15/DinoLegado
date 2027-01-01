import { BIOSHA_TAUNTS } from '@dinorpg/core/models/biosha/bioshaEvent.js';
import type { FightStep } from '@dinorpg/core/models/fight/fightStep.js';

/**
 * Biosha talks while he fights: one boast when everybody is on the field, and up to two more at the start of
 * his own turns, far from each other. He never says the same one twice in a fight. The steps are only read by
 * the replay, so his words change nothing in the result.
 */
export function addBioshaTaunts(
	steps: readonly FightStep[],
	bossId: number,
	finalPhase = false,
	random = Math.random
): FightStep[] {
	const turns = steps.flatMap((step, index) =>
		step.action === 'newTurn' && step.fighter.id === bossId ? [index] : []
	);
	const opening = steps.findIndex(step => step.action === 'prepare');
	const moments = [...new Set([opening, turns[0], turns[Math.floor((turns.length + 1) / 2)]])].filter(
		index => index !== undefined && index >= 0
	);

	const boasts = [...BIOSHA_TAUNTS];
	const result: FightStep[] = [];
	for (const [index, step] of steps.entries()) {
		result.push(step);
		if (!moments.includes(index)) continue;
		const text =
			finalPhase && index === moments[0]
				? 'biosha.rageOpening'
				: 'biosha.taunts.' + boasts.splice(Math.floor(random() * boasts.length), 1)[0];
		result.push({
			action: 'fightText',
			text: { type: 'talk', speakerFid: bossId, text }
		});
	}
	return result;
}
