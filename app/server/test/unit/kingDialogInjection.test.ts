import { dialogDefinitions } from '@dinorpg/core/models/dialogs/data/index.js';
import type { RuntimeDialog } from '@dinorpg/core/models/dialogs/dialogRuntime.js';
import { describe, expect, it, vi } from 'vitest';

import { applyDialogInjections } from '../../src/Dialog/Controller/dialog.injection.js';
import { normalizeDialogs } from '../../src/Dialog/Controller/dialog.normalize.js';
import { validateDialogs } from '../../src/Dialog/Controller/dialog.validation.js';
import {
	findDialogFightPhaseByReturnPhase,
	resolveDialogReturnPhase
} from '../../src/Dialog/Controller/dialogReturnPhase.controller.js';
import { dialogFightAllowsGroup } from '../../src/Fight/Service/processDialogFight.service.js';

vi.mock('../../src/prisma.js', () => ({ prisma: {} }));

function loadRuntimeDialogs(): Map<string, RuntimeDialog> {
	const dialogs = normalizeDialogs(dialogDefinitions);
	applyDialogInjections(dialogs);
	validateDialogs(dialogs);
	return new Map(dialogs.map(dialog => [dialog.id, dialog]));
}

const FIGHT_TYPES = new Set(['startFight', 'fight', 'fightGroup']);

describe('Combates en conversaciones inyectadas (búsqueda del Rey de Dinovilla)', () => {
	it('una fase de combate con prefijo de inyección vuelve a su fase de victoria con el mismo prefijo', () => {
		expect(resolveDialogReturnPhase('king_vener_fight', true)).toBe('king_vener_fight_win');
		expect(resolveDialogReturnPhase('king_vener_fight', false)).toBeUndefined();
		// Los identificadores de siempre no cambian.
		expect(resolveDialogReturnPhase('fight', true)).toBe('fight_win');
		expect(resolveDialogReturnPhase('water_fight', true)).toBe('water_win');
		expect(resolveDialogReturnPhase('fire_fight', true)).toBe('fire_win');
		expect(resolveDialogReturnPhase('combat', true)).toBe('combat_win');
		expect(resolveDialogReturnPhase('begin', true)).toBeUndefined();
	});

	it('todo combate de conversación vuelve a una fase que existe, o a ninguna', () => {
		for (const dialog of loadRuntimeDialogs().values()) {
			for (const phase of Object.values(dialog.phases)) {
				if (!phase.special.some(special => FIGHT_TYPES.has(special.type))) continue;
				const returnPhaseId = resolveDialogReturnPhase(phase.id, true);
				if (returnPhaseId === undefined) continue;
				if (phase.id.startsWith('king_'))
					expect(dialog.phases[returnPhaseId], `${dialog.id}:${phase.id}`).toBeDefined();
				// Antes del cambio solo había identificadores exactos: ninguno existente cambia de destino.
				if (!phase.id.startsWith('king_'))
					expect(phase.id.includes('_') && returnPhaseId.startsWith(phase.id)).toBe(false);
			}
		}
	});

	it('el Venerable recibe la conversación del Rey con su combate y su fase de victoria', () => {
		const venerable = loadRuntimeDialogs().get('venerable')!;
		expect(venerable.phases.begin.next).toContain('king_vener_frappe');
		expect(venerable.links.king_vener_frappe.target).toBe('king_vener_frappe');
		expect(venerable.phases.king_vener_fight.special).toEqual([
			{ type: 'fightGroup', monsters: ['vener4'], friends: [] }
		]);
		const win = venerable.phases.king_vener_fight_win;
		expect(win.effects).toEqual([{ type: 'scenario', scenario: 'king', phase: 4 }]);
		expect(win.next).toEqual(['king_vener_cayest']);
		expect(findDialogFightPhaseByReturnPhase(venerable, 'king_vener_fight_win')?.id).toBe('king_vener_fight');
		expect(venerable.phases.king_vener_done.effects).toEqual([{ type: 'scenario', scenario: 'king', phase: 5 }]);
	});

	it('el enlace inyectado lleva la condición del Rey además de la suya', () => {
		const link = loadRuntimeDialogs().get('venerable')!.links.king_vener_frappe;
		expect(JSON.stringify(link.cond)).toContain('"king"');
		expect(JSON.stringify(link.cond)).toContain('vkill');
	});

	it('el combate contra el Venerable se hace en grupo, como el «fightgroup» del original', () => {
		expect(dialogFightAllowsGroup('venerable', 'king_vener_fight')).toBe(true);
		expect(dialogFightAllowsGroup('venerable', 'fight')).toBe(false);
	});

	it('el Chamán Lacio recibe la conversación del Rey', () => {
		const shaman = loadRuntimeDialogs().get('shaman_mou')!;
		expect(shaman.phases.begin.next).toContain('king_shaman_potion');
		expect(shaman.phases.king_shaman_remede.effects).toEqual([{ type: 'scenario', scenario: 'king', phase: 3 }]);
	});
});
