import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { Action, actionList } from '../../src/models/dinoz/dinozActions.js';
import { DINOZ_STATE } from '../../src/models/dinoz/dinozState.js';
import { GatherType } from '../../src/models/enums/GatherType.js';
import { MapZone } from '../../src/models/enums/MapZone.js';
import { PlaceEnum } from '../../src/models/enums/PlaceEnum.js';
import {
	getMineZone,
	MINE_ACTIONS_PER_SHIFT,
	MINE_PLACE,
	MINE_SHIFT_HOURS,
	MINE_SHIFT_MS,
	MINE_SKILLS,
	mineGatherTypes,
	minePendingIngredients,
	mineShiftPart,
	mineSpots,
	mineZoneLocks,
	mineZones
} from '../../src/models/mine/mine.js';
import { placeListv2 } from '../../src/models/place/placeListv2.js';
import { Skill } from '../../src/models/skills/skillList.js';
import { parseCondition } from '../../src/models/utils/conditions/parseConditions.js';

const ALL_MINE_SKILLS = MINE_SKILLS.map(entry => entry.skill);

describe('Mina de las Minas de Coral — zonas y requisitos', () => {
	it('está en las Minas de Coral y dura jornadas de 24 horas que gastan las 3 acciones del día', () => {
		expect(MINE_PLACE).toBe(PlaceEnum.MINES_DE_CORAIL);
		expect(MINE_SHIFT_HOURS).toBe(24);
		expect(MINE_ACTIONS_PER_SHIFT).toBe(3);
		expect(actionList[Action.MINE]).toEqual({ name: Action.MINE, imgName: 'act_explore' });
		expect(DINOZ_STATE.mining).toBe('mining');
	});

	it('pide el nivel acordado en cada zona', () => {
		expect(Object.fromEntries(mineZones.map(zone => [zone.key, zone.minLevel]))).toEqual({
			dinoland: 1,
			jungle: 10,
			iles: 15,
			gtc: 15,
			steppe: 20,
			nimbao: 30,
			caush: 40
		});
	});

	it('pide terminar las dos búsquedas de Nimbao y la de Caushemesh, y nada en las demás zonas', () => {
		expect(getMineZone('nimbao')?.condition).toBe('scenario(nimbao,42+)+scenario(nimba2,52+)');
		expect(getMineZone('caush')?.condition).toBe('scenario(caush,44+)');
		for (const zone of mineZones.filter(entry => !['nimbao', 'caush'].includes(entry.key))) {
			expect(zone.condition, zone.key).toBeUndefined();
		}
		for (const zone of mineZones) {
			if (zone.condition) expect(() => parseCondition(zone.condition!)).not.toThrow();
		}
	});

	it('toma los lugares de cada zona del mapa, y los cuatro puntos de recolección de Caushemesh por su nombre', () => {
		for (const zone of mineZones.filter(entry => entry.key !== 'caush')) {
			for (const placeId of zone.places) {
				expect(placeListv2[placeId].map, zone.key).not.toBe(MapZone.ALL);
			}
		}
		expect(getMineZone('iles')?.places).toContain(PlaceEnum.MINES_DE_CORAIL);
		expect(
			getMineZone('caush')
				?.places.map(placeId => placeListv2[placeId].name)
				.sort()
		).toEqual(['ccrane', 'cextra', 'cporte', 'cpuits']);
	});

	it('tiene puntos de recolección en todas las zonas para un Dino con las cinco habilidades', () => {
		const types = mineGatherTypes(ALL_MINE_SKILLS);
		for (const zone of mineZones) {
			expect(mineSpots(zone, types).length, zone.key).toBeGreaterThan(0);
		}
	});
});

describe('Mina — habilidades de recolección', () => {
	it('abre la caza, la rebusca, la pesca, la energía y las plantas con la habilidad más alta de cada rama', () => {
		expect(mineGatherTypes([Skill.CHASSEUR_DE_DRAGON])).toEqual([GatherType.HUNT]);
		expect(mineGatherTypes([Skill.ARCHEOLOGUE])).toEqual([GatherType.SEEK]);
		expect(mineGatherTypes([Skill.MAITRE_PECHEUR])).toEqual([GatherType.FISH]);
		expect(mineGatherTypes([Skill.FISSION_ELEMENTAIRE])).toEqual([GatherType.ENERGY1, GatherType.ENERGY2]);
		expect(mineGatherTypes([Skill.OEIL_DE_LYNX])).toEqual([
			GatherType.CUEILLE1,
			GatherType.CUEILLE2,
			GatherType.CUEILLE3,
			GatherType.CUEILLE4
		]);
	});

	it('no abre nada con las habilidades de recolección de niveles más bajos', () => {
		expect(
			mineGatherTypes([
				Skill.APPRENTI_PECHEUR,
				Skill.PECHEUR_CONFIRME,
				Skill.CUEILLETTE,
				Skill.FOUILLE,
				Skill.PARATONNERRE,
				Skill.CHASSEUR_DE_GOUPIGNON,
				Skill.CHASSEUR_DE_GEANT
			])
		).toEqual([]);
	});

	it('solo reparte los puntos del tipo que abre cada habilidad', () => {
		const spots = mineSpots(getMineZone('iles')!, mineGatherTypes([Skill.MAITRE_PECHEUR]));
		expect(spots.length).toBeGreaterThan(0);
		expect(spots.every(spot => spot.type === GatherType.FISH)).toBe(true);
	});

	it('dice por qué no se puede elegir una zona: nivel, búsqueda o habilidad', () => {
		const nimbao = getMineZone('nimbao')!;
		expect(mineZoneLocks(nimbao, { level: 30, skillIds: ALL_MINE_SKILLS }, true)).toEqual([]);
		expect(mineZoneLocks(nimbao, { level: 29, skillIds: ALL_MINE_SKILLS }, true)).toEqual(['level']);
		expect(mineZoneLocks(nimbao, { level: 30, skillIds: ALL_MINE_SKILLS }, false)).toEqual(['quest']);
		expect(mineZoneLocks(nimbao, { level: 50, skillIds: [] }, true)).toEqual(['skill']);
	});
});

describe('Mina — lo guardado', () => {
	it('lee los ingredientes guardados en orden y descarta lo que no es una cantidad', () => {
		expect(minePendingIngredients({ '12': 2, '3': 1, x: 4, '7': 0 })).toEqual([
			{ ingredientId: 3, quantity: 1 },
			{ ingredientId: 12, quantity: 2 }
		]);
		expect(minePendingIngredients(null)).toEqual([]);
		expect(minePendingIngredients([1, 2])).toEqual([]);
	});
});

describe('Mina — salir antes de acabar la jornada', () => {
	const end = new Date('2026-12-22T10:00:00Z');
	it.each([
		[0, 0, 0],
		[7.99, 499, 0],
		[8, 500, 1],
		[23.99, 1499, 2],
		[24, 1500, 3],
		[30, 1500, 3]
	])('con %s horas trabajadas da %s de oro y %s recolecciones', (hours, gold, actions) => {
		const now = new Date(end.getTime() - MINE_SHIFT_MS + hours * 3_600_000);
		expect(mineShiftPart(end, now)).toEqual({ gold, actions });
	});
});

describe('Mina — textos', () => {
	const localesDir = join(dirname(fileURLToPath(import.meta.url)), '../../../../app/client/src/i18n/locales');
	const keys = [
		'action.name.mine',
		'action.description.mine',
		'dinoz.hud.mining',
		'pageTitle.mine',
		'mine.title',
		'mine.intro',
		'mine.rules',
		'mine.confirm',
		'mine.shift.endsIn',
		'mine.report.title',
		'toast.mine.dinozMining',
		'toast.mine.notMining',
		'toast.mine.unknownZone',
		'mine.pending.title',
		'mine.shift.continues',
		'mine.shift.confirmLeave',
		'notifications.mineShift.saved',
		'notifications.mineShift.paid',
		'notifications.mineShift.lost',
		...mineZones.map(zone => `mine.zone.${zone.key}`),
		...mineZones.filter(zone => zone.condition).map(zone => `mine.quest.${zone.key}`),
		...['feature', 'place', 'dead', 'busy', 'group', 'actions', 'cooldown'].flatMap(block => [
			`mine.blocked.${block}`,
			`toast.mine.blocked.${block}`
		]),
		...['level', 'quest', 'skill'].flatMap(lock => [`mine.locked.${lock}`, `toast.mine.locked.${lock}`]),
		...['hunt', 'seek', 'fish', 'energy', 'cueille'].map(skill => `mine.skills.${skill}`)
	];

	it.each(['ES', 'EN', 'FR', 'DE'])('tiene todos los textos de la mina en %s', lang => {
		const json = JSON.parse(readFileSync(join(localesDir, `${lang}.json`), 'utf8'));
		const missing = keys.filter(
			key =>
				typeof key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], json) !==
				'string'
		);
		expect(missing).toEqual([]);
	});
});
