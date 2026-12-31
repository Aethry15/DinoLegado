import {
	BIOSHA_FINAL_PHASE_REWARD,
	BIOSHA_WEAK_DAMAGE,
	BIOSHA_XP_MULTIPLIER,
	bioshaFinalPhase,
	bioshaWeak
} from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { Boss, bossList } from '@dinorpg/core/models/monster/bossList.js';
import type { MonsterFiche } from '@dinorpg/core/models/monster/monsterFiche.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';

/** How the client draws him in his final phase. */
export const BIOSHA_FINAL_DISPLAY = 'biosha_rage';

/**
 * Biosha as an attack that starts now finds him. The phase does not change in the middle of a fight: whoever
 * takes him to a tenth of his life opens it for the next one.
 */
export function bioshaNow(
	event: { hp: number; maxHp: number; endAt: Date },
	now: Date
): { boss: MonsterFiche; xpMultiplier: number } {
	const base = bossList[Boss.BIOSHA];
	const boss: MonsterFiche = {
		...base,
		hp: event.hp,
		maxHp: event.maxHp,
		...(bioshaWeak(event.endAt, now) ? { damageTaken: BIOSHA_WEAK_DAMAGE } : {})
	};
	if (!bioshaFinalPhase(event)) return { boss, xpMultiplier: BIOSHA_XP_MULTIPLIER };
	return {
		boss: {
			...boss,
			display: BIOSHA_FINAL_DISPLAY,
			gold: (base.gold ?? 1) * BIOSHA_FINAL_PHASE_REWARD,
			skills: [...(base.skills ?? []), Skill.M_BIOSHA_REBOOT, Skill.M_BIOSHA_VIRUS]
		},
		xpMultiplier: BIOSHA_XP_MULTIPLIER * BIOSHA_FINAL_PHASE_REWARD
	};
}
