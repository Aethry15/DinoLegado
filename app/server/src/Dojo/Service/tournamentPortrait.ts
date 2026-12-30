import type { TeamLeader } from '@dinorpg/core/models/dojo/tournament.js';
import type { FighterRecap } from '@dinorpg/core/models/fight/fightResult.js';
import { z } from 'zod';

const portraitSchema = z.object({ id: z.number(), name: z.string(), display: z.string() });

export function firstSelectedDino(selection: readonly number[], available: readonly TeamLeader[]) {
	const first = available.find(dino => dino.id === selection[0]);
	return first && { id: first.id, name: first.name, display: first.display };
}

export function tournamentPortrait(
	team: { representative: unknown; dinoz: TeamLeader[] } | null,
	fighters: readonly Pick<FighterRecap, 'type' | 'attacker' | 'id' | 'name' | 'display'>[],
	attacker: boolean
) {
	const portrait = portraitSchema.safeParse(team?.representative);
	if (portrait.success) return portrait.data;

	// Old archives have no selection order. Preserve their original lowest-id portrait.
	return fighters.find(f => f.type === 'dinoz' && f.attacker === attacker) ?? team?.dinoz[0] ?? null;
}
