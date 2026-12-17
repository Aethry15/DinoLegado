import { describe, expect, it } from 'vitest';

import { nimbaoVenerableMorgDialog } from '../../src/models/dialogs/data/nimbao.dialog.js';
import { venerableDialog } from '../../src/models/dialogs/data/venerable.dialog.js';

// Nimbao paso 12 (nimbao.xml): conversación inyectada en la del Venerable. En el original el combate es
// `fight="vener3"`; aquí, a petición del usuario, se ve al Venerable debilitado solo contra Morg.
describe('Nimbao: la emboscada de Morg en la Guarida', () => {
	it('es una conversación del Venerable, no un personaje aparte llamado Morg', () => {
		expect(nimbaoVenerableMorgDialog.name).toBe('npc.venerable.name');
		expect(nimbaoVenerableMorgDialog.pnj).toMatchObject({ gfx: 'vener' });
		const begin = nimbaoVenerableMorgDialog.phases.begin;
		// Empieza con el saludo de siempre y la opción «Creo que estoy viendo algo raro».
		expect(begin.text).toBe('npc.venerable.intro.dialog.begin');
		expect(begin.next).toEqual(['morg']);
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

	it('la conversación de siempre del Venerable no sale a la vez (pasos 12 a 41)', () => {
		expect(JSON.stringify(venerableDialog.cond)).toContain('12');
		expect(JSON.stringify(venerableDialog.cond)).not.toContain('14');
	});
});
