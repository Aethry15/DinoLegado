import { describe, expect, it } from 'vitest';

import { gulomChutesDialog, gulomDarkWorldDialog } from '../../../src/models/dialogs/data/gulom.dialog.js';
import { dialogDefinitions } from '../../../src/models/dialogs/data/index.js';
import { PlaceEnum } from '../../../src/models/enums/PlaceEnum.js';
import { Item, itemList } from '../../../src/models/items/itemList.js';
import { GULOM_GROUP, gulomMissions } from '../../../src/models/missions/data/gulom.missions.js';
import { missionList } from '../../../src/models/missions/data/index.js';
import { Boss, bossList } from '../../../src/models/monster/bossList.js';
import { monsterByKey } from '../../../src/models/monster/monsterKeyMap.js';
import { placeListv2 } from '../../../src/models/place/placeListv2.js';
import { shopListV2 } from '../../../src/models/shop/shopListV2.js';
import { evalCondition } from '../../../src/models/utils/conditions/evalConditions.js';
import { parseCondition } from '../../../src/models/utils/conditions/parseConditions.js';

const mission = (key: string) => gulomMissions.find(m => m.key === key)!;
/** La condición ya viene parseada: se compara su forma serializada. */
const moveCondition = (from: PlaceEnum, to: PlaceEnum) =>
	JSON.stringify(placeListv2[from].moves.find(move => move.target === to)?.condition ?? null);

describe('Gulom — misiones del Mundo Sombra', () => {
	it('registra las 5 misiones en orden, encadenadas, en el grupo de Gulom', () => {
		expect(gulomMissions.map(m => m.key)).toEqual(['truci', 'ouestu', 'truci2', 'monte', 'lumi']);
		expect(gulomMissions.every(m => m.group === GULOM_GROUP)).toBe(true);
		expect(gulomMissions.map(m => m.condition ?? null)).toEqual([
			null,
			'mission(truci)',
			'mission(ouestu)',
			'mission(truci2)',
			'mission(monte)'
		]);
		for (const m of gulomMissions) expect(missionList).toContain(m);
	});

	it('conserva las recompensas originales', () => {
		expect(mission('truci').rewards).toEqual([{ type: 'XP', value: 40 }]);
		expect(mission('ouestu').rewards).toEqual([{ type: 'GOLD', value: 1000 }]);
		expect(mission('truci2').rewards).toEqual([
			{ type: 'XP', value: 40 },
			{ type: 'GOLD', value: 500 }
		]);
		expect(mission('monte').rewards).toEqual([
			{ type: 'XP', value: 50 },
			{ type: 'GOLD', value: 2000 }
		]);
		expect(mission('lumi').rewards).toEqual([
			{ type: 'XP', value: 60 },
			{ type: 'GOLD', value: 6000 }
		]);
	});

	it('cada misión se entrega a Gulom en el Remolino', () => {
		for (const m of gulomMissions) {
			expect(m.goals.at(-1)).toEqual({
				type: 'VALIDATE',
				npcKey: 'gulom',
				place: PlaceEnum.GOUFFRE,
				nameKey: 'npc.gulom.name'
			});
		}
	});

	it('limpieza: 10 Pirhan-os en el Remolino, 10 en la Torre y 5 Garouzore en el Portal', () => {
		const kills = mission('truci').goals.flatMap(goal => (goal.type === 'KILL' ? [goal.kill] : []));
		expect(kills.map(kill => [kill.place, kill.count, kill.monsterKeys])).toEqual([
			[PlaceEnum.GOUFFRE, 10, ['piraos', 'pirao2']],
			[PlaceEnum.TOUR_SOMBRE, 10, ['piraos', 'pirao2']],
			[PlaceEnum.PORTAIL, 5, ['garouz']]
		]);
	});

	it('la Torre Sombra enfrenta al Guardián de la Cima en el primer torreón', () => {
		expect(monsterByKey.upgrd).toBe(bossList[Boss.SUMMIT_GUARDIAN]);
		// Sin gráfico el Guardián no se dibuja en el combate.
		expect(bossList[Boss.SUMMIT_GUARDIAN].display).toBe('upgrd');
		const fight = mission('monte').goals.find(goal => goal.type === 'FIGHT_ACTION');
		expect(fight).toMatchObject({
			fightAction: { monsterKeys: ['upgrd'], place: PlaceEnum.TOUR_SOMBRE_DONJON_1 }
		});
	});

	it('la luz pide una Energía Fuego en la Torre, el Portal y la Isla', () => {
		const gifts = mission('lumi').goals.flatMap(goal => (goal.type === 'USE_INGREDIENT' ? [goal] : []));
		expect(gifts.map(goal => [goal.place, goal.ingredientKey, goal.quantity])).toEqual([
			[PlaceEnum.TOUR_SOMBRE, 'energie_feu', 1],
			[PlaceEnum.PORTAIL, 'energie_feu', 1],
			[PlaceEnum.DARK_FAKE, 'energie_feu', 1]
		]);
	});

	it('permite ir y volver a ??? sin Orbe solo durante los objetivos de la Capitana en esa isla', () => {
		const route = placeListv2[PlaceEnum.GOUFFRE].moves.find(m => m.target === PlaceEnum.DARK_FAKE)!.condition!;
		const condition = typeof route === 'string' ? parseCondition(route) : route;
		const canEnter = (key: string, step: number) =>
			evalCondition(
				{
					dinoz: { statusIds: new Set() },
					missions: { currentMissionKey: key, currentMissionStep: step, finishedMissionKeys: new Set(['roid']) }
				} as never,
				condition
			);
		const steps = Array.from({ length: 24 }, (_, i) => i);
		expect(steps.filter(i => canEnter('roie', i))).toEqual([2, 3]);
		expect(steps.filter(i => canEnter('roif', i))).toEqual([6, 7, 8]);
		expect(steps.filter(i => canEnter('roid', i))).toEqual([]);
	});

	it('el mapa ya abre la Isla y la subida a la Torre con las claves de estas misiones', () => {
		const island = moveCondition(PlaceEnum.GOUFFRE, PlaceEnum.DARK_FAKE);
		for (const key of ['ouestu', 'truci2', 'lumi']) expect(island).toContain(`"key":"${key}"`);
		expect(moveCondition(PlaceEnum.TOUR_SOMBRE, PlaceEnum.TOUR_SOMBRE_1)).toContain('"key":"monte"');
		expect(moveCondition(PlaceEnum.CHUTES_MUTANTES, PlaceEnum.GOSOMB)).toContain('"morsso"');
		expect(moveCondition(PlaceEnum.CHUTES_MUTANTES, PlaceEnum.GOSOMB)).toContain('"gulom"');
		expect(placeListv2[PlaceEnum.GOUFFRE].moves).toContainEqual(
			expect.objectContaining({ target: PlaceEnum.RETOUR_SURFACE })
		);
		expect(moveCondition(PlaceEnum.GOUFFRE, PlaceEnum.RETOUR_SURFACE)).toBe('null');
	});
});

describe('Gulom — diálogos y Elixir', () => {
	it('los dos diálogos están registrados y dependen de la función gulom', () => {
		expect(dialogDefinitions).toContain(gulomChutesDialog);
		expect(dialogDefinitions).toContain(gulomDarkWorldDialog);
		expect(gulomChutesDialog.place).toBe(PlaceEnum.CHUTES_MUTANTES);
		expect(gulomDarkWorldDialog.place).toBe(PlaceEnum.GOUFFRE);
	});

	it('el viaje gasta un Elixir de vida y lleva a todo el grupo al Remolino', () => {
		const travel = gulomChutesDialog.phases.travel!;
		expect(travel.special).toEqual([{ type: 'useItem', itemId: Item.ELIXIR_OF_LIFE, count: 1 }]);
		expect(travel.effects).toEqual([{ type: 'moveRandom', places: [PlaceEnum.GOUFFRE], all: true }]);
	});

	it('el Orbe Oscuro se entrega una sola vez, después de la última misión', () => {
		expect(gulomDarkWorldDialog.phases.orb!.effects).toEqual([{ type: 'effect', effect: 'morsso' }]);
		expect(gulomDarkWorldDialog.phases.missions!.special).toEqual([{ type: 'missions', group: GULOM_GROUP }]);
	});

	it('Chen vende el Elixir de vida a 10.000 de oro', () => {
		const elixir = shopListV2.CHENS_SKILLSHACK.listItemsSold.find(
			item => item.id === itemList[Item.ELIXIR_OF_LIFE].itemId
		);
		expect(elixir?.price).toBe(10000);
	});
});

describe('Torre Sombra: la puerta del Guardián de la Torre y la subida a los torreones', () => {
	const doorAndClimb = (mission: string | null, smog = 0) => {
		const context = {
			missions: { currentMissionKey: mission, currentMissionStep: 0, finishedMissionKeys: new Set<string>() },
			user: { scenarios: { smog: { progression: smog } } }
		} as never;
		const offered = (to: PlaceEnum) => {
			const condition = placeListv2[PlaceEnum.TOUR_SOMBRE].moves.find(m => m.target === to)!.condition!;
			return evalCondition(context, typeof condition === 'string' ? parseCondition(condition) : condition);
		};
		return [offered(PlaceEnum.TOUR_SOMBRE_ENTREE), offered(PlaceEnum.TOUR_SOMBRE_1)];
	};

	it('nunca ofrece los dos destinos a la vez: comparten el mismo punto del mapa', () => {
		// Sin subida en curso: solo la puerta del Guardián de la Torre (Llave de Sylvanegra).
		expect(doorAndClimb(null)).toEqual([true, false]);
		// Misión «Torre Sombra» de Gulom, «Visita al Mundo Sombra» o Smog 15-16: solo la subida.
		expect(doorAndClimb('monte')).toEqual([false, true]);
		expect(doorAndClimb('roif')).toEqual([false, true]);
		expect(doorAndClimb(null, 15)).toEqual([false, true]);
		expect(doorAndClimb(null, 16)).toEqual([false, true]);
	});
});
