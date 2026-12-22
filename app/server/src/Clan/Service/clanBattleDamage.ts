import type { FightStep } from '@dinorpg/core/models/fight/fightStep.js';

/**
 * Damage each fighter dealt to the other side in a fight, from its recorded steps: the blows, and the life
 * lost to its poison, burns, acid blood and the like. Blows on its own side (a hypnotized Dinoz) do not count.
 */
export function clanBattleDamage(
	steps: readonly FightStep[],
	fighters: readonly { id: number; attacker: boolean }[]
): Map<number, number> {
	const sides = new Map(fighters.map(fighter => [fighter.id, fighter.attacker]));
	const dealt = new Map<number, number>();
	const add = (by: number, targetSide: boolean | undefined, damage: number | null) => {
		if (!damage || damage < 0 || !sides.has(by) || sides.get(by) === targetSide) return;
		dealt.set(by, (dealt.get(by) ?? 0) + damage);
	};
	for (const step of steps) {
		// Reinforcements join mid-fight, so their side comes with the step.
		if (step.action === 'hit') add(step.fighter.id, sides.get(step.target.id) ?? step.target.attacker, step.damage);
		else if (step.action === 'looseHp' && step.by !== undefined) add(step.by, sides.get(step.fid), step.hp);
	}
	return dealt;
}
