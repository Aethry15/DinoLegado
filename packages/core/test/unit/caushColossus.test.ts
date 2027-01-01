import { describe, expect, it } from 'vitest';

import { caushDialogs } from '../../src/models/dialogs/data/caush.dialog.js';
import { MapZone } from '../../src/models/enums/MapZone.js';
import { PlaceEnum } from '../../src/models/enums/PlaceEnum.js';
import { Boss, bossList } from '../../src/models/monster/bossList.js';
import { monsterByKey } from '../../src/models/monster/monsterKeyMap.js';
import { placeListv2 } from '../../src/models/place/placeListv2.js';
import {
	CAUSH_COLOSSI,
	CAUSH_COLOSSUS_VICTORIES,
	caushColossusTag,
	caushColossusText,
	countCaushColossusVictories,
	getCaushColossusByPlace,
	getCaushColossusByZone,
	isCaushColossusHunt
} from '../../src/models/scenarios/data/caushColossus.js';

describe('Colosos de Caushemesh', () => {
	it('solo se cazan con la búsqueda entre los pasos 28 y 30', () => {
		expect([27, 28, 29, 30, 31].map(isCaushColossusHunt)).toEqual([false, true, true, true, false]);
	});

	it('cada Coloso vive en la zona del original (tchaud, magnet, caush)', () => {
		expect(getCaushColossusByZone(MapZone.GTOUTCHAUD)?.boss).toBe(Boss.DWARF_ARCHELION);
		expect(getCaushColossusByZone(MapZone.STEPPE)?.boss).toBe(Boss.BEHEMOTIN);
		expect(getCaushColossusByZone(MapZone.CAUSHEMESH)?.boss).toBe(Boss.SERPETHER);
		expect(getCaushColossusByZone(MapZone.DINOLAND)).toBeNull();
		expect(getCaushColossusByZone(undefined)).toBeNull();
	});

	it('reconoce los lugares reales del mapa, también los de la ciudad de Caushemesh', () => {
		const at = (place: PlaceEnum) => getCaushColossusByPlace(placeListv2[place])?.key;
		expect(at(PlaceEnum.CPYRA2)).toBe('serpe');
		expect(at(PlaceEnum.CPORTE)).toBe('serpe');
		expect(at(PlaceEnum.CITADELLE_DU_ROI)).toBe('behemu');
		expect(at(PlaceEnum.FORGES_DU_GTC)).toBe('arcadu');
		expect(at(PlaceEnum.DINOVILLE)).toBeUndefined();
		expect(getCaushColossusByPlace(placeListv2[PlaceEnum.ANYWHERE])).toBeNull();
		expect(getCaushColossusByPlace(undefined)).toBeNull();
	});

	it('los tres tienen ficha, clave de monstruo y las cifras de DinoLegado', () => {
		// DinoLegado los bajó para 3 Dinos de nivel 40 (monsters.xml: nivel 75, 1000 PV); la experiencia no cambia.
		const expected = {
			serpe: [55, 750, 500, 50, 50],
			behemu: [55, 800, 500, 55, 60],
			arcadu: [55, 800, 500, 55, 60]
		};
		for (const colossus of CAUSH_COLOSSI) {
			const fiche = bossList[colossus.boss];
			expect(fiche.name).toBe(colossus.key);
			expect(monsterByKey[colossus.key]).toBe(fiche);
			expect([fiche.level, fiche.hp, fiche.xp, fiche.bonus_attack, fiche.bonus_defense]).toEqual(
				expected[colossus.key]
			);
		}
	});

	it('cuenta las victorias seguidas guardadas como etiquetas', () => {
		expect(countCaushColossusVictories([], 'serpe')).toBe(0);
		expect(countCaushColossusVictories(['caush_serpe_1', 'caush_behemu_1', 'qte5'], 'serpe')).toBe(1);
		expect(countCaushColossusVictories(['caush_serpe_1', 'caush_serpe_2', 'caush_serpe_3'], 'serpe')).toBe(
			CAUSH_COLOSSUS_VICTORIES
		);
		// Una etiqueta suelta sin las anteriores no cuenta.
		expect(countCaushColossusVictories(['caush_serpe_2'], 'serpe')).toBe(0);
		expect(caushColossusTag('arcadu', 2)).toBe('caush_arcadu_2');
	});

	it('da el texto de huida o de caída', () => {
		expect(caushColossusText('behemu', false)).toBe('scenarios.caush.colossus.behemu.fled');
		expect(caushColossusText('behemu', true)).toBe('scenarios.caush.colossus.behemu.eradicated');
	});
});

describe('Caushemesh parte 3: diálogos', () => {
	const byId = new Map(caushDialogs.map(dialog => [dialog.id, dialog]));

	it('todo enlace lleva a una fase que existe, y toda fase siguiente a un enlace que existe', () => {
		for (const dialog of caushDialogs) {
			for (const link of Object.values(dialog.links)) {
				expect(dialog.phases[link.target ?? link.id], `${dialog.id}: enlace ${link.id}`).toBeDefined();
			}
			for (const phase of Object.values(dialog.phases)) {
				for (const next of phase.next ?? []) {
					expect(dialog.links[next], `${dialog.id}: fase ${phase.id} -> ${next}`).toBeDefined();
				}
			}
		}
	});

	it('el Maestro caído pelea contra el Behemotin y deja la búsqueda en el paso 28', () => {
		const dialog = byId.get('caush_fallen_master')!;
		expect(dialog.phases.fight.special).toEqual([{ type: 'fightGroup', monsters: ['behem2'], friends: [] }]);
		expect(dialog.phases.fight_win.effects).toEqual([{ type: 'scenario', scenario: 'caush', phase: 28 }]);
		expect(monsterByKey.behem2).toBe(bossList[Boss.BEHEMOUNT]);
	});

	it('Sofía pide confirmación antes de romper el límite y del baño de éter', () => {
		const sofia = byId.get('caush_sofia')!;
		expect(sofia.phases.yes.effects).toEqual([{ type: 'effect', effect: 'lvlup1' }]);
		expect(sofia.phases.newskill.effects).toEqual([{ type: 'effect', effect: 'newski' }]);
		for (const id of ['yes', 'no', 'newskill', 'no2']) {
			expect(sofia.links[id].confirm, id).toBe(true);
		}
		expect(sofia.phases.begin.next).toEqual(['rah', 'niveau', 'ether']);
	});
});
