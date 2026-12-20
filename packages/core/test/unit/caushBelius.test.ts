import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { caushDialogs } from '../../src/models/dialogs/data/caush.dialog.js';
import { Boss, bossList } from '../../src/models/monster/bossList.js';
import { monsterByKey } from '../../src/models/monster/monsterKeyMap.js';
import { Reward } from '../../src/models/rewards/rewardList.js';
import { rewardIdByKey } from '../../src/models/rewards/rewardsKeyMap.js';

const PART_5 = [
	'caush_cassandre_night',
	'caush_chrysanthe_night',
	'caush_mandra_hangover',
	'caush_sofia_party',
	'caush_belius',
	'caush_belius_taurus',
	'caush_sofia_villa',
	'caush_end'
];

describe('Caushemesh parte 5: Belius, Taurus y el final', () => {
	const byId = new Map(caushDialogs.map(dialog => [dialog.id, dialog]));
	const effectsOf = (dialogId: string, phaseId: string) => byId.get(dialogId)!.phases[phaseId].effects ?? [];
	const scenarioOf = (dialogId: string, phaseId: string) =>
		effectsOf(dialogId, phaseId).find(effect => effect.type === 'scenario');

	it('Belius y Taurus tienen las fichas de monsters.xml (belius, beliu2, tauru2)', () => {
		const pick = (boss: Boss) => {
			const fiche = bossList[boss];
			return [fiche.level, fiche.hp, fiche.xp, fiche.display, Object.values(fiche.elements)];
		};
		expect(monsterByKey.belius).toBe(bossList[Boss.BELIUS]);
		expect(monsterByKey.beliu2).toBe(bossList[Boss.BELIUS_2]);
		expect(monsterByKey.tauru2).toBe(bossList[Boss.TAURUS_2]);
		// DinoLegado: Belius ajustado para tres Dinos de nivel 40 para pelearlo en grupo (MT: 90, 1000, 10:10:20:10:40).
		expect(pick(Boss.BELIUS)).toEqual([50, 400, 1000, 'belius', [5, 5, 10, 5, 20]]);
		expect(pick(Boss.BELIUS_2)).toEqual([90, 1500, 0, 'belius', [10, 10, 20, 10, 40]]);
		expect(pick(Boss.TAURUS_2)).toEqual([90, 2000, 0, 'taurus', [40, 10, 10, 10, 10]]);
	});

	it('las amazonas cuentan la noche al día siguiente del reencuentro (paso 37 a 38)', () => {
		for (const id of ['caush_cassandre_night', 'caush_chrysanthe_night']) {
			expect(scenarioOf(id, 'super')?.phase).toBe(38);
		}
		expect(byId.get('caush_cassandre_night')!.inject).toEqual([
			{ dialogId: 'caush_cassandre', phaseId: 'begin', linkIds: ['super'] }
		]);
		expect(byId.get('caush_chrysanthe_night')!.inject).toEqual([
			{ dialogId: 'caush_chrysanthe', phaseId: 'begin', linkIds: ['super'] }
		]);
	});

	it('Belius se pelea solo y el paso 41 se guarda al vencerlo (antes de que aparezca Taurus)', () => {
		const belius = byId.get('caush_belius')!;
		expect(belius.phases.fight.special).toEqual([{ type: 'fightGroup', monsters: ['belius'], friends: [] }]);
		expect(scenarioOf('caush_belius', 'fight_win')?.phase).toBe(41);
		expect(effectsOf('caush_belius', 'aide')).toEqual([]);
	});

	it('Mandrágora y Sofía pelean al lado del Dino contra Taurus y Belius (pasos 41 a 43)', () => {
		const final = byId.get('caush_belius_taurus')!;
		expect(final.phases.fight.special).toEqual([
			{ type: 'fightGroup', monsters: ['tauru2', 'beliu2'], friends: ['mandra', 'sofia'] }
		]);
		expect(scenarioOf('caush_belius_taurus', 'fight_win')?.phase).toBe(42);
		expect(effectsOf('caush_belius_taurus', 'gone')).toEqual([
			{ type: 'collection', collection: 'belius' },
			{ type: 'scenario', scenario: 'caush', phase: 43 }
		]);
	});

	it('Sofía en la Villa cierra la búsqueda y la sala del trono da el Muñeco Mandrágora una vez', () => {
		const villa = byId.get('caush_sofia_villa')!;
		expect(villa.links.troph.cond).toBeDefined();
		expect(scenarioOf('caush_sofia_villa', 'retour')?.phase).toBe(44);
		expect(effectsOf('caush_end', 'recomp')).toEqual([{ type: 'collection', collection: 'caush' }]);
		expect(byId.get('caush_end')!.links.recomp.cond).toBeDefined();
		expect(rewardIdByKey.belius).toBe(Reward.BELIUS);
		expect(rewardIdByKey.caush).toBe(Reward.CAUSH);
	});

	it('los avances de la parte 5 solo están en fases finales o en la vuelta del combate', () => {
		for (const id of PART_5) {
			for (const phase of Object.values(byId.get(id)!.phases)) {
				const advances = (phase.effects ?? []).some(effect => effect.type === 'scenario');
				if (advances && phase.id !== 'fight_win') expect(phase.next ?? [], `${id}:${phase.id}`).toEqual([]);
			}
		}
	});

	it('todos los textos de la parte 5 existen en los cuatro idiomas', () => {
		const localesDir = join(dirname(fileURLToPath(import.meta.url)), '../../../../app/client/src/i18n/locales');
		const keys = new Set<string>();
		for (const id of PART_5) {
			const dialog = byId.get(id)!;
			keys.add(dialog.name);
			for (const phase of Object.values(dialog.phases)) {
				if (phase.text) keys.add(phase.text);
				if (phase.name) keys.add(phase.name);
			}
			for (const link of Object.values(dialog.links)) keys.add(link.text);
		}
		for (const lang of ['ES', 'EN', 'FR', 'DE']) {
			const json = JSON.parse(readFileSync(join(localesDir, `${lang}.json`), 'utf8'));
			const missing = [...keys].filter(
				key =>
					typeof key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], json) !==
					'string'
			);
			expect(missing, lang).toEqual([]);
		}
	});
});
