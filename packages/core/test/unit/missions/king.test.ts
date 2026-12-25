import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { dialogDefinitions } from '../../../src/models/dialogs/data/index.js';
import { kingDialogs } from '../../../src/models/dialogs/data/king.dialog.js';
import { PlaceEnum } from '../../../src/models/enums/PlaceEnum.js';
import { ingredientList } from '../../../src/models/ingredients/ingredientList.js';
import { missionList } from '../../../src/models/missions/data/index.js';
import { KING_MISSION_GROUP, kingMissions } from '../../../src/models/missions/data/king.missions.js';
import { monsterByKey } from '../../../src/models/monster/monsterKeyMap.js';
import { placeListv2 } from '../../../src/models/place/placeListv2.js';
import { KING_SCENARIO_KEY, KING_SCENARIO_STEPS } from '../../../src/models/scenarios/data/kingScenario.js';
import { scenarioList } from '../../../src/models/scenarios/scenarioList.js';
import { parseCondition } from '../../../src/models/utils/conditions/parseConditions.js';

const byId = new Map(kingDialogs.map(dialog => [dialog.id, dialog]));
const mission = (key: string) => kingMissions.find(m => m.key === key)!;
const scenarioEffects = (dialogId: string) =>
	Object.values(byId.get(dialogId)!.phases).flatMap(phase =>
		(phase.effects ?? []).flatMap(effect => (effect.type === 'scenario' ? [[phase.id, effect.phase]] : []))
	);
const moveCondition = (from: PlaceEnum, to: PlaceEnum) =>
	JSON.stringify(placeListv2[from].moves.find(move => move.target === to)?.condition ?? null);

describe('Búsqueda del Rey de Dinovilla — escenario y diálogos (roi.xml)', () => {
	it('registra el escenario king con un sid propio y el castillo abierto en el paso 6', () => {
		expect(scenarioList.king.key).toBe(KING_SCENARIO_KEY);
		const sids = Object.values(scenarioList).map(scenario => scenario.sid);
		expect(new Set(sids).size).toBe(sids.length);
		expect(scenarioList.king.maxProgression).toBe(KING_SCENARIO_STEPS.CASTLE_OPEN);
		// El mapa ya pedía estos pasos: el Puesto de Guardia desde el 1 y el castillo desde el 6.
		expect(moveCondition(PlaceEnum.CINEMA_PARADINO, PlaceEnum.POSTE_DE_GARDE)).toBe(
			JSON.stringify(parseCondition('scenario(king,1+)'))
		);
		expect(moveCondition(PlaceEnum.POSTE_DE_GARDE, PlaceEnum.CHATEAU_DE_DINOVILLE)).toBe(
			JSON.stringify(parseCondition('scenario(king,6+)'))
		);
	});

	it('avanza el escenario 0 → 6 en el orden del original, cada paso en su lugar', () => {
		const steps = kingDialogs.flatMap(dialog =>
			scenarioEffects(dialog.id).map(([phase, step]) => ({ dialog: dialog.id, place: dialog.place, phase, step }))
		);
		expect(steps.map(s => [s.dialog, s.place, s.step])).toEqual([
			['king_guard', PlaceEnum.DINOVILLE, 1],
			['king_captain_lichen', PlaceEnum.POSTE_DE_GARDE, 2],
			['king_shaman', PlaceEnum.FOSSELAVE, 3],
			['king_vener', PlaceEnum.REPAIRE_DU_VENERABLE, 4],
			['king_vener', PlaceEnum.REPAIRE_DU_VENERABLE, 5],
			['king_captain_potion', PlaceEnum.POSTE_DE_GARDE, 6]
		]);
		// Tras el combate, el paso 4 va en fight_win (prueba de la victoria para el servidor).
		expect(scenarioEffects('king_vener')[0]).toEqual(['fight_win', 4]);
	});

	it('solo empieza con el Trozo de Orbe Oscuro, y solo con la función roi activa (o un administrador)', () => {
		expect(JSON.stringify(byId.get('king_guard')!.cond)).toBe(
			JSON.stringify(parseCondition('(admin()|active(roi))+fx(morsso)+scenario(king,0)'))
		);
	});

	it('el Chamán y el Venerable se inyectan en su conversación de siempre (sin personajes repetidos)', () => {
		expect(byId.get('king_shaman')!.inject).toEqual([
			{ dialogId: 'shaman_mou', phaseId: 'begin', linkIds: ['potion'] }
		]);
		expect(byId.get('king_vener')!.inject).toEqual([{ dialogId: 'venerable', phaseId: 'begin', linkIds: ['frappe'] }]);
		const hosts = new Set(dialogDefinitions.map(dialog => dialog.id));
		expect(hosts.has('shaman_mou') && hosts.has('venerable')).toBe(true);
		// El Venerable pide haberle vencido y se esconde mientras está herido en Nimbao.
		expect(JSON.stringify(byId.get('king_vener')!.cond)).toBe(
			JSON.stringify(
				parseCondition('!(scenario(nimbao,14+)+scenario(nimbao,41-))+scenario(king,3)+(fx(vkill)|admin())')
			)
		);
	});

	it('el combate es contra vener4, en grupo como el «fightgroup» del original', () => {
		const fight = byId.get('king_vener')!.phases.fight;
		expect(fight.special).toEqual([{ type: 'fightGroup', monsters: ['vener4'], friends: [] }]);
		expect(monsterByKey.vener4).toBeDefined();
	});

	it('la Capitana del castillo da las misiones del grupo roi cuando el Rey lo pide (etiqueta roi)', () => {
		const captain = byId.get('king_captain_missions')!;
		expect(captain.phases.mission.special).toEqual([{ type: 'missions', group: KING_MISSION_GROUP }]);
		expect(JSON.stringify(captain.links.mission.cond)).toBe(JSON.stringify(parseCondition('tag(roi)')));
		expect(byId.get('king_king')!.phases.toobad.effects).toEqual([{ type: 'tag', name: 'roi' }]);
	});
});

describe('Búsqueda del Rey de Dinovilla — misiones de la Capitana, parte 1 (missions/roi.xml)', () => {
	it('registra las seis misiones encadenadas en el grupo roi, con su experiencia original', () => {
		expect(kingMissions.map(m => [m.key, m.condition ?? null, m.rewards])).toEqual([
			['roia', null, [{ type: 'XP', value: 50 }]],
			['roib', 'mission(roia)', [{ type: 'XP', value: 80 }]],
			['roic', 'mission(roib)', [{ type: 'XP', value: 100 }]],
			['roid', 'mission(roic)', [{ type: 'XP', value: 100 }]],
			['roie', 'mission(roid)', [{ type: 'XP', value: 80 }]],
			['roif', 'mission(roie)', [{ type: 'XP', value: 200 }]]
		]);
		for (const m of kingMissions) {
			expect(m.group).toBe(KING_MISSION_GROUP);
			expect(missionList).toContain(m);
		}
	});

	it('las seis se entregan volviendo con la Capitana al castillo, y solo al final', () => {
		for (const m of kingMissions) {
			expect(m.goals.filter(goal => goal.type === 'VALIDATE')).toHaveLength(1);
			expect(m.goals.at(-1), m.key).toEqual({
				type: 'VALIDATE',
				npcKey: 'king_captain',
				place: PlaceEnum.CHATEAU_DE_DINOVILLE,
				nameKey: byId.get('king_captain_missions')!.name
			});
		}
	});

	it('Los baúles están locos: 2, 4 y 6 mímicos en Dinovilla, la casa de Papy Joe y el Puerto', () => {
		const kills = mission('roia').goals.flatMap(goal => (goal.type === 'KILL' ? [goal.kill] : []));
		expect(kills.map(kill => [kill.place, kill.count, kill.monsterKeys, kill.force])).toEqual([
			[PlaceEnum.DINOVILLE, 2, ['mimic'], true],
			[PlaceEnum.PAPY_JOE, 4, ['mimic'], true],
			[PlaceEnum.PORT_DE_PRECHE, 6, ['mimic'], true]
		]);
	});

	it('Fuga de maná: 4 Meros Lujidanos y 2 Energías Rayo a Broc', () => {
		const gives = mission('roib').goals.flatMap(goal =>
			goal.type === 'USE_INGREDIENT' ? [[goal.place, goal.ingredientKey, goal.quantity]] : []
		);
		expect(gives).toEqual([
			[PlaceEnum.ATELIER_BROC, 'merou_lujidane', 4],
			[PlaceEnum.ATELIER_BROC, 'energie_foudre', 2]
		]);
		const ingredientNames = new Set(Object.values(ingredientList).map(ingredient => ingredient.name));
		for (const [, key] of gives) expect(ingredientNames.has(key as string)).toBe(true);
	});

	it('Liquen mana-activo: el liquen y la Capitana con sus poses originales', () => {
		const talks = mission('roic').goals.flatMap(goal =>
			goal.type === 'TALK' && goal.display === 'dialog'
				? [[goal.place, goal.gfx, goal.background, goal.frame ?? null]]
				: []
		);
		expect(talks).toEqual([
			[PlaceEnum.FOSSELAVE, 'shaman', '1', null],
			[PlaceEnum.POSTE_DE_GARDE, 'garde_dnv', '2', 'pouf'],
			[PlaceEnum.POSTE_DE_GARDE, 'garde_dnv', '2', 'talk'],
			[PlaceEnum.DINOVILLE, 'garde_dnv', '3', 'pouf'],
			[PlaceEnum.FORCEBRUT, 'garde_dnv', '4', 'pouf']
		]);
		const fight = mission('roic').goals.find(goal => goal.type === 'FIGHT_ACTION');
		expect(fight?.type === 'FIGHT_ACTION' && fight.fightAction.monsterKeys).toEqual(['vener4']);
	});
});

/** Objetivos de una misión en una línea legible: lugar + lo que se pide. */
const route = (key: string) =>
	mission(key).goals.map(goal => {
		switch (goal.type) {
			case 'AT':
				return `ir ${placeListv2[goal.place!].name}`;
			case 'TALK':
				return `hablar ${goal.display === 'dialog' ? `${goal.gfx}/${goal.background}/${goal.frame ?? '-'}` : ''}`;
			case 'KILL':
				return `matar ${goal.kill.count} ${goal.kill.monsterKeys} en ${placeListv2[goal.kill.place!].name}`;
			case 'FIGHT_ACTION':
				return `combate ${goal.fightAction.monsterKeys} en ${placeListv2[goal.fightAction.place!].name}`;
			case 'USE_INGREDIENT':
				return `dar ${goal.quantity} ${goal.ingredientKey}`;
			case 'VALIDATE':
				return `volver ${placeListv2[goal.place!].name}`;
			default:
				return goal.type;
		}
	});

describe('Búsqueda del Rey de Dinovilla — misiones del Mundo Sombra, parte 2', () => {
	it('Historia del Mundo Sombra: Gulom (survivor) seca un Brote oscuro en fake2', () => {
		expect(route('roid')).toEqual([
			'ir dkchut',
			'hablar survivor/1/-',
			'ir fake2',
			'hablar survivor/1/-',
			'dar 1 pousse_sombre',
			'hablar survivor/1/-',
			'volver chato'
		]);
		const ingredientNames = new Set(Object.values(ingredientList).map(ingredient => ingredient.name));
		expect(ingredientNames.has('pousse_sombre')).toBe(true);
		// fake2 solo se abre desde el Portal con esta misión en curso o hecha.
		expect(moveCondition(PlaceEnum.PORTAIL, PlaceEnum.DARK_FAKE_2)).toBe(
			JSON.stringify(parseCondition('curmission(roid)|mission(roid)'))
		);
	});

	it('Historia del Mundo Sombra 2: 4, 2, 4 y 6 fuegos fatuos, también fuera de fake2', () => {
		expect(route('roie')).toEqual([
			'ir fake2',
			'matar 4 feufol en fake2',
			'ir fake',
			'matar 2 feufol en fake',
			'ir dktow',
			'matar 4 feufol en dktow',
			'ir dkbao',
			'matar 6 feufol en dkbao',
			'volver chato'
		]);
	});

	it('Visita al Mundo Sombra: el Rey (blabla) recorre el Mundo Sombra y sube a la Torre Sombra', () => {
		expect(route('roif')).toEqual([
			'ir dkchut',
			'hablar roi/3/blabla',
			'matar 2 garouz en dkchut',
			'ir dkbao',
			'hablar roi/3/blabla',
			'matar 10 piraos en dkbao',
			'ir fake',
			'hablar roi/3/blabla',
			'matar 5 amanpe en fake',
			'ir fake2',
			'hablar roi/3/blabla',
			'matar 3 feufol en fake2',
			'hablar roi/3/blabla',
			'ir dktow',
			'hablar roi/3/blabla',
			'ir dktow3',
			'combate towgrd en dktow3',
			'ir dktow4',
			'combate upgrd en dktow4',
			'ir dktowa',
			'hablar roi/4/blabla',
			'combate updwn en dktowa',
			'volver chato'
		]);
		// Los guardianes son jefes: existen como monstruos de misión.
		for (const key of ['towgrd', 'upgrd', 'updwn'] as const) expect(monsterByKey[key]).toBeDefined();
		// Durante la visita se sube por dentro de la torre, no por la puerta del Guardián.
		expect(moveCondition(PlaceEnum.TOUR_SOMBRE, PlaceEnum.TOUR_SOMBRE_1)).toContain('roif');
	});
});

describe('Búsqueda del Rey de Dinovilla — textos', () => {
	it('todos los textos existen en los cuatro idiomas', () => {
		const localesDir = join(dirname(fileURLToPath(import.meta.url)), '../../../../../app/client/src/i18n/locales');
		const keys = new Set<string>(['scenarios.king.name', 'fight.monster.vener4']);
		for (const dialog of kingDialogs) {
			keys.add(dialog.name);
			for (const phase of Object.values(dialog.phases)) {
				if (phase.text) keys.add(phase.text);
				if (phase.name) keys.add(phase.name);
			}
			for (const link of Object.values(dialog.links)) keys.add(link.text);
		}
		for (const m of kingMissions) {
			keys.add(m.nameKey);
			keys.add(m.beginKey);
			keys.add(m.endKey);
			for (const goal of m.goals) {
				if (goal.type === 'TALK') {
					keys.add(goal.nameKey);
					keys.add(goal.textKey);
				}
				if (goal.type === 'ACTION') {
					keys.add(goal.nameKey);
					keys.add(goal.descriptionKey);
				}
				if (goal.type === 'VALIDATE') keys.add(goal.nameKey);
				if (goal.type === 'USE_INGREDIENT') keys.add(goal.nameKey);
				if (goal.type === 'KILL' && goal.kill.displayNameKey) keys.add(goal.kill.displayNameKey);
				if (goal.type === 'KILL') for (const key of goal.kill.monsterKeys ?? []) keys.add(`fight.monster.${key}`);
				if (goal.type === 'FIGHT_ACTION') {
					for (const key of goal.fightAction.monsterKeys ?? []) keys.add(`fight.monster.${key}`);
					keys.add(goal.fightAction.nameKey);
					if (goal.fightAction.beginText) keys.add(goal.fightAction.beginText);
					if (goal.fightAction.winText) keys.add(goal.fightAction.winText);
				}
			}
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
