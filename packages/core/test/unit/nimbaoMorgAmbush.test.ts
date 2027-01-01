import { describe, expect, it } from 'vitest';

import type { ConditionsContext } from '../../src/models/conditions/conditionsContext.js';
import { nimbaoVenerableMorgDialog } from '../../src/models/dialogs/data/nimbao.dialog.js';
import { venerableDialog } from '../../src/models/dialogs/data/venerable.dialog.js';
import { evalCondition } from '../../src/models/utils/conditions/evalConditions.js';

/** Jugador en la Guarida con la búsqueda de Nimbao en el paso dado. */
function atNimbaoStep(step: number): ConditionsContext {
	return {
		now: new Date('2026-12-17T12:00:00Z'),
		session: { dialogSeed: 1, tags: new Set(), currentTab: 'main' },
		dinoz: {
			id: 1,
			userId: 'user-1',
			level: 30,
			life: 100,
			placeKey: 'vener',
			statusIds: new Set(),
			effectKeys: new Set(),
			skillKeys: new Set(),
			equipKeys: new Set(),
			raceKey: 'winks',
			friendKey: null
		},
		user: {
			id: 'user-1',
			isAdmin: false,
			objectKeys: new Set(),
			ingredientQuantities: {},
			collectionKeys: new Set(),
			scenarios: { nimbao: { progression: step } },
			uvars: {},
			gvars: {},
			dinozCount: 1,
			points: 0
		},
		missions: { finishedMissionKeys: new Set() },
		world: {
			activeFeatures: new Set(['nimbao']),
			activeConfigs: new Set(),
			completedDungeonKeys: new Set(),
			completedClanActionKeys: new Set(),
			canFightMonsterKeys: new Set()
		}
	} as ConditionsContext;
}

/** Opciones que el jugador ve al empezar a hablar con el Venerable. */
const openingChoices = (step: number) =>
	nimbaoVenerableMorgDialog.phases.begin.next!.filter(id => {
		const cond = nimbaoVenerableMorgDialog.links[id]!.cond;
		return !cond || evalCondition(atNimbaoStep(step), cond);
	});

// Nimbao paso 12 (nimbao.xml): conversación inyectada en la del Venerable. En el original el combate es
// `fight="vener3"`; aquí, a petición del usuario, se ve al Venerable debilitado solo contra Morg.
describe('Nimbao: la emboscada de Morg en la Guarida', () => {
	it('es una conversación del Venerable, no un personaje aparte llamado Morg', () => {
		expect(nimbaoVenerableMorgDialog.name).toBe('npc.venerable.name');
		expect(nimbaoVenerableMorgDialog.pnj).toMatchObject({ gfx: 'vener' });
		const begin = nimbaoVenerableMorgDialog.phases.begin;
		// Empieza con el saludo de siempre y la opción «Creo que estoy viendo algo raro».
		expect(begin.text).toBe('npc.venerable.intro.dialog.begin');
		expect(begin.next).toEqual(['morg', 'grr']);
		expect(nimbaoVenerableMorgDialog.links.morg.text).toBe('npc.nimbao.venerMorg.choice.morg');
		// Morg solo aparece en sus frases.
		for (const id of ['morg', 'haha', 'aide']) {
			expect(nimbaoVenerableMorgDialog.phases[id].name).toBe('npc.nimbao.names.morg');
			expect(nimbaoVenerableMorgDialog.phases[id].pnj).toMatchObject({ gfx: 'morg' });
		}
	});

	it('el combate es el Venerable debilitado contra Morg (el Dino no pelea)', () => {
		expect(nimbaoVenerableMorgDialog.phases.fight.special).toEqual([
			{ type: 'fightGroup', monsters: ['morg'], friends: ['vener3'] }
		]);
		expect(nimbaoVenerableMorgDialog.phases.fight_win.effects).toEqual([
			{ type: 'scenario', scenario: 'nimbao', phase: 13 }
		]);
		expect(nimbaoVenerableMorgDialog.phases.fin.effects).toEqual([{ type: 'scenario', scenario: 'nimbao', phase: 14 }]);
	});

	it('en el paso 12 la conversación lleva a la emboscada', () => {
		expect(openingChoices(12)).toEqual(['morg']);
	});

	it('quien sale y vuelve tras el combate (paso 13) retoma la conversación sin pelear otra vez', () => {
		expect(openingChoices(13)).toEqual(['grr']);
		expect(nimbaoVenerableMorgDialog.links.grr.target).toBe('grr');
		expect(nimbaoVenerableMorgDialog.phases.grr.next).toEqual(['fin']);
	});

	it('la conversación de siempre del Venerable no sale a la vez (pasos 12 a 41)', () => {
		expect(JSON.stringify(venerableDialog.cond)).toContain('12');
		expect(JSON.stringify(venerableDialog.cond)).not.toContain('14');
	});
});
