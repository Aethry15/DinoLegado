import { describe, expect, it } from 'vitest';

import { dialogDefinitions } from '../../src/models/dialogs/data/index.js';
import { GRIZORG_FIRST_WIN_TAG, nimba2GrizorgFinalDialog } from '../../src/models/dialogs/data/nimba2.dialog.js';

type Dialog = (typeof dialogDefinitions)[number];
type Phase = Dialog['phases'][string];

/** Fase a la que vuelve el servidor tras ganar (resolveDialogReturnPhase). */
const RETURN_PHASE: Record<string, string> = {
	water_fight: 'water_win',
	fire_fight: 'fire_win',
	attack: 'attack_win',
	show: 'show_win',
	fight: 'fight_win',
	ready: 'ready_win',
	combat: 'combat_win'
};

const isFight = (phase: Phase) =>
	(phase.special ?? []).some(special => ['startFight', 'fight', 'fightGroup'].includes(special.type));
const savesWin = (phase: Phase | undefined) =>
	(phase?.effects ?? []).some(effect => ['scenario', 'collection', 'tag', 'effect'].includes(effect.type));
const advancesStory = (phase: Phase) =>
	(phase.effects ?? []).some(effect => effect.type === 'scenario' || effect.type === 'collection');

function phasesAfter(dialog: Dialog, fromId: string): Phase[] {
	const seen = new Set<string>();
	const pending = [fromId];
	while (pending.length > 0) {
		const id = pending.shift()!;
		if (seen.has(id)) continue;
		seen.add(id);
		for (const linkId of dialog.phases[id]?.next ?? []) pending.push(dialog.links[linkId]?.target ?? linkId);
	}
	seen.delete(fromId);
	return [...seen].map(id => dialog.phases[id]).filter((phase): phase is Phase => phase !== undefined);
}

describe('una victoria en un combate de conversación no se pierde', () => {
	it('si una fase posterior avanza la historia, la victoria ya quedó guardada en la fase de retorno', () => {
		const lost: string[] = [];
		for (const dialog of dialogDefinitions) {
			for (const fight of Object.values(dialog.phases).filter(isFight)) {
				const returnId = RETURN_PHASE[fight.id];
				const returnPhase = returnId ? dialog.phases[returnId] : undefined;
				if (!returnPhase || savesWin(returnPhase)) continue;
				if ((fight.special ?? []).some(special => special.type === 'status')) continue;
				if (phasesAfter(dialog, returnId).some(advancesStory)) lost.push(`${dialog.id}:${fight.id}`);
			}
		}
		expect(lost).toEqual([]);
	});

	it('Grizorg (nimba2 paso 48): ganar la primera fase deja ir directo a la segunda, y la marca se borra al final', () => {
		const { phases, links } = nimba2GrizorgFinalDialog;
		expect(phases.fight_win.effects).toContainEqual({ type: 'tag', name: GRIZORG_FIRST_WIN_TAG });
		expect(phases.begin.next).toEqual(['mandra', 'duel2']);
		expect(links.duel2.target).toBe('duel2');
		expect(links.duel2.cond).toEqual({ type: 'tag', key: GRIZORG_FIRST_WIN_TAG });
		expect(links.mandra.cond).toEqual({ type: 'not', condition: { type: 'tag', key: GRIZORG_FIRST_WIN_TAG } });
		expect(phases.combat_win.effects).toContainEqual({ type: 'removeTag', name: GRIZORG_FIRST_WIN_TAG });
	});
});
