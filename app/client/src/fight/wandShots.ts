import type { FighterRecap } from '@dinorpg/core/models/fight/fightResult.js';
import type { FightStep } from '@dinorpg/core/models/fight/fightStep.js';
import { KORGON_RAY, korgonType, type Wand, wandType } from '@dinorpg/core/models/wandDuel/wandDuel.js';

type HitStep = Extract<FightStep, { action: 'hit' }>;

/** The assault of whoever has a wand, and not one of his skills, which are seen as always. */
const isShot = (step: FightStep, wands: ReadonlyMap<number, unknown>): step is HitStep =>
	step.action === 'hit' && !step.skill && wands.has(step.fighter.id);

const ENDS_ASSAULT: ReadonlySet<FightStep['action']> = new Set(['moveTo', 'moveBack', 'newTurn', 'statusTurn']);

/**
 * The duel of the wands in the history of a fight: whoever has one casts from where he is, so the run up to his
 * target and back is left out. A monster without one that answers him does run up to him: the history takes for
 * granted that they are next to each other.
 */
export function planWandShots(fighters: readonly FighterRecap[], fight: readonly FightStep[]) {
	const wands = new Map(fighters.flatMap(({ id, wand }) => (wand ? [[id, wand] as const] : [])));
	/** Steps that are not seen. */
	const stays = new Set<number>();
	/** Steps before which a monster runs up to somebody, or goes back to its place. */
	const comes = new Map<number, number>();
	const returns = new Map<number, number>();
	if (!wands.size) return { wands, stays, comes, returns };

	/** Those who cast from their place during this assault, and the monster that has gone up to one of them. */
	const casting = new Set<number>();
	let away: number | undefined;
	for (const [i, step] of fight.entries()) {
		if (away !== undefined) {
			if (ENDS_ASSAULT.has(step.action)) returns.set(i, away);
			const fallen = (step.action === 'death' || step.action === 'leave') && step.fighter.id === away;
			if (fallen || returns.has(i)) away = undefined;
		}
		if (step.action === 'moveTo' && !step.skill && wands.has(step.fid)) {
			// Somebody who covers a friend also runs, but to the friend and not to who he hits next.
			const next = fight.slice(i + 1).find(later => later.action === 'hit' && later.fighter.id === step.fid);
			if (!next || !isShot(next, wands) || next.target.id !== step.tid) continue;
			stays.add(i);
			casting.add(step.fid);
		} else if (step.action === 'moveBack') {
			if (casting.delete(step.fid)) stays.add(i);
		} else if (step.action === 'newTurn' || step.action === 'statusTurn') {
			casting.clear();
		} else if (
			step.action === 'hit' &&
			away === undefined &&
			casting.has(step.target.id) &&
			!wands.has(step.fighter.id)
		) {
			comes.set(i, step.target.id);
			away = step.fighter.id;
		}
	}
	if (away !== undefined) returns.set(fight.length, away);
	return { wands, stays, comes, returns };
}

/** The spell of a wand: the Korgons, whatever their mask, cast their green ray. */
export const wandSpell = (fighter: Pick<FighterRecap, 'display'>, wand: Wand) =>
	fighter.display === korgonType(wand) ? KORGON_RAY : wandType(wand);
