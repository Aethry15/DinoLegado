import { dialogDefinitions } from '@dinorpg/core/models/dialogs/data/index.js';
import type { RuntimeDialog } from '@dinorpg/core/models/dialogs/dialogRuntime.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { describe, expect, it, vi } from 'vitest';

import { applyDialogInjections } from '../../src/Dialog/Controller/dialog.injection.js';
import { normalizeDialogs } from '../../src/Dialog/Controller/dialog.normalize.js';
import { validateDialogs } from '../../src/Dialog/Controller/dialog.validation.js';
import { digTreasures } from '../../src/Dinoz/Controller/digTreasures.controller.js';
import { dialogFightAllowsGroup } from '../../src/Fight/Service/processDialogFight.service.js';

vi.mock('../../src/prisma.js', () => ({ prisma: {} }));

function loadRuntimeDialogs(): Map<string, RuntimeDialog> {
	const dialogs = normalizeDialogs(dialogDefinitions);
	applyDialogInjections(dialogs);
	validateDialogs(dialogs);
	return new Map(dialogs.map(dialog => [dialog.id, dialog]));
}

describe('Búsqueda del Mahamuti (alzaim) en el servidor', () => {
	it('Papy José recibe las conversaciones de la búsqueda, cada una con la condición de su paso', () => {
		const papy = loadRuntimeDialogs().get('papy_joe')!;
		for (const link of [
			'alzaim_papy_start_hello',
			'alzaim_papy_photo_accept',
			'alzaim_papy_archives_recher',
			'alzaim_papy_wait_alors',
			'alzaim_papy_too_early_wait',
			'alzaim_papy_son_photo',
			'alzaim_papy_reward_heureux'
		]) {
			expect(papy.phases.begin.next, link).toContain(link);
			expect(JSON.stringify(papy.links[link].cond), link).toContain('"alzaim"');
		}
		// Las respuestas copiadas también llevan su condición: no se puede repetir la entrega de tickets.
		expect(JSON.stringify(papy.links.alzaim_papy_reward_cadeau.cond)).toContain('"alzaim"');
		expect(papy.phases.alzaim_papy_reward_cadeau.effects).toEqual([
			{ type: 'giveItem', itemId: 115, count: 6, ignoreLimit: true },
			{ type: 'scenario', scenario: 'alzaim', phase: 19 }
		]);
	});

	it('el Guía, el Vendedor de salchichas, el Profesor, Calaveri, el Vendedor de vino y Jovebozé reciben la suya', () => {
		const dialogs = loadRuntimeDialogs();
		const hosts: Array<[string, string, string]> = [
			['guide', 'begin', 'alzaim_guide_p13'],
			['merguez_seller', 'begin', 'alzaim_merguez_crame'],
			['professor_eugene', 'talk', 'alzaim_professor_demarch'],
			['skully_missions', 'begin', 'alzaim_skully_accidents'],
			['skully_end', 'begin', 'alzaim_skully_accidents'],
			['clinic_wine_seller', 'begin', 'alzaim_wine_seller_clinic_vente'],
			['joveboze', 'begin', 'alzaim_joveboze_inject_poiss']
		];
		for (const [host, phase, link] of hosts) {
			expect(dialogs.get(host)!.phases[phase].next, `${host}:${link}`).toContain(link);
		}
	});

	it('el combate contra el Rapacarapace se hace en grupo, como el «fightgroup» del original', () => {
		expect(dialogFightAllowsGroup('alzaim_fight', 'fight')).toBe(true);
	});

	it('excavaciones: foto en los Pilares (paso 1→2) y sal de lava en Fosalava (9→10), detrás de la de nimba2', () => {
		const photo = digTreasures.find(t => t.id === 'alzaim_photo')!;
		expect(photo.place).toBe(PlaceEnum.PYLONES_DE_MAGNETITES);
		expect(photo.rewards).toEqual([
			{ type: 'scenario', scenarioKey: 'alzaim', progression: 2, messageKey: 'scenarios.alzaim.texts.dig_photo' }
		]);
		const salt = digTreasures.find(t => t.id === 'alzaim_salt')!;
		expect(salt.place).toBe(PlaceEnum.FOSSELAVE);
		expect(salt.rewards).toEqual([
			{ type: 'scenario', scenarioKey: 'alzaim', progression: 10, messageKey: 'scenarios.alzaim.texts.dig_salt' }
		]);
		// En Fosalava manda la primera que cumple la condición: la de Don Fuego sigue antes.
		const lavaDigs = digTreasures.filter(t => t.place === PlaceEnum.FOSSELAVE).map(t => t.id);
		expect(lavaDigs).toEqual(['fuego_salt', 'alzaim_salt']);
	});
});
