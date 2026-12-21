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

describe('Medallón de tres ojos (fmedal) en el servidor', () => {
	it('cada personaje recibe sus conversaciones, con la condición de la búsqueda', () => {
		const dialogs = loadRuntimeDialogs();
		const hosts: Array<[string, string, string]> = [
			['professor_eugene', 'talk', 'fmedal_professor_book_legend'],
			['professor_eugene', 'talk', 'fmedal_professor_page_page'],
			['nimba2_menthos_palace', 'begin', 'fmedal_menthos_palace_biblio'],
			['nimba2_menthos_obs', 'begin', 'fmedal_menthos_book_ques5'],
			['nimba2_menthos_obs', 'begin', 'fmedal_menthos_translated_missing'],
			['nimba2_menthos_obs', 'begin', 'fmedal_menthos_too_early_wait'],
			['nimba2_menthos_obs', 'begin', 'fmedal_menthos_hint_fragment'],
			['nimba2_mandra_villa', 'begin', 'fmedal_mandragore_denies_missing'],
			['nimba2_mandra_villa', 'begin', 'fmedal_mandragore_cocktail_missing'],
			['nimba2_mandra_villa', 'begin', 'fmedal_mandragore_key_dur'],
			['nimba2_mandra_villa', 'begin', 'fmedal_mandragore_reminder_dur'],
			['bao_bob', 'begin', 'fmedal_bob_page_envol'],
			['bao_bob', 'begin', 'fmedal_bob_hint_picole'],
			['bao_bob', 'begin', 'fmedal_bob_ritual_sang'],
			['clinic_anna_services', 'begin', 'fmedal_nurse_cuite'],
			['caush_sofia_villa', 'begin', 'fmedal_sofia_hint_stuff'],
			['coral_miner', 'begin', 'fmedal_miner_hint_medal'],
			['king_king', 'begin', 'fmedal_king_hint_roi'],
			['gulom_dkchut', 'begin', 'fmedal_gulom_hint_medal'],
			['forge_smith', 'begin', 'fmedal_forge_broken_medal'],
			['forge_smith', 'begin', 'fmedal_forge_broken_collect'],
			['clinic_wine_seller', 'begin', 'fmedal_wine_seller_present_vin'],
			['alzaim_wine_seller', 'begin', 'fmedal_wine_seller_present_vin'],
			['broc', 'begin', 'fmedal_broc_travel']
		];
		for (const [host, phase, link] of hosts) {
			expect(dialogs.get(host)!.phases[phase].next, `${host}:${link}`).toContain(link);
			expect(JSON.stringify(dialogs.get(host)!.links[link].cond), link).toContain('"fmedal"');
		}
	});

	it('el combate contra Rhubarbapapa se hace en grupo, como el «fightgroup» del original', () => {
		expect(dialogFightAllowsGroup('fmedal_awaken', 'fight')).toBe(true);
	});

	it('7 fragmentos en 7 lugares donde no se excava otra cosa', () => {
		const digs = digTreasures.filter(t => t.id.startsWith('fmedal_'));
		expect(digs.map(d => d.rewards)).toEqual(
			[133, 134, 135, 136, 137, 138, 139].map(itemId => [{ type: 'item', itemId, quantity: 1 }])
		);
		expect(digs.map(d => d.place)).toEqual([
			PlaceEnum.PORTE_DE_SYLVENOIRE,
			PlaceEnum.BAO_BOB,
			PlaceEnum.CPYRA2,
			PlaceEnum.MINES_DE_CORAIL,
			PlaceEnum.CHATEAU_DE_DINOVILLE,
			PlaceEnum.CHUTES_DE_NIRVANA,
			PlaceEnum.TOUR_SOMBRE
		]);
		for (const dig of digs) expect(digTreasures.filter(t => t.place === dig.place)).toEqual([dig]);
	});
});
