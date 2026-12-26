import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { alzaimMissionDialogs } from '../../../src/models/dialogs/data/alzaim.dialog.js';
import { dialogDefinitions } from '../../../src/models/dialogs/data/index.js';
import { PlaceEnum } from '../../../src/models/enums/PlaceEnum.js';
import { ingredientList } from '../../../src/models/ingredients/ingredientList.js';
import { ALZAIM_MISSION_GROUP, alzaimMissions } from '../../../src/models/missions/data/alzaim.missions.js';
import { missionList } from '../../../src/models/missions/data/index.js';
import { NPC_MISSION_LISTS } from '../../../src/models/missions/npcMissionRewards.js';
import { monsterByKey } from '../../../src/models/monster/monsterKeyMap.js';
import { placeListv2 } from '../../../src/models/place/placeListv2.js';
import { parseCondition } from '../../../src/models/utils/conditions/parseConditions.js';

const cond = (source: string) => JSON.stringify(parseCondition(source));
const byId = new Map(alzaimMissionDialogs.map(dialog => [dialog.id, dialog]));

/** Los pasos de una misión, con las claves de lugar del original (`marche`, `dnv`...). */
const route = (key: string) =>
	alzaimMissions
		.find(m => m.key === key)!
		.goals.map(goal => {
			switch (goal.type) {
				case 'AT':
					return `ir ${goal.hidden ? '(oculto) ' : ''}${placeListv2[goal.place!]!.name}`;
				case 'TALK':
					return `hablar ${goal.display === 'dialog' ? goal.gfx : ''}`;
				case 'ACTION':
					return `hacer ${goal.actionKey!.split('_').at(-1)}`;
				case 'USE_INGREDIENT':
					return `dar ${goal.quantity} ${goal.ingredientKey}`;
				case 'FIGHT_ACTION':
					return `combate ${goal.fightAction.monsterKeys!.length} ${[...new Set(goal.fightAction.monsterKeys)]}`;
				case 'DIG':
					return `excavar ${placeListv2[goal.place]!.name}`;
				case 'WAIT':
					return `esperar ${goal.duration} s`;
				case 'VALIDATE':
					return `volver ${placeListv2[goal.place!]!.name}`;
				default:
					return goal.type;
			}
		});

describe('Misiones de Al Zeimuera (missions/alzaimeur.xml)', () => {
	it('registra las cinco, encadenadas y con la experiencia y el oro del original', () => {
		const xp = (value: number) => ({ type: 'XP', value });
		const gold = (value: number) => ({ type: 'GOLD', value });
		expect(alzaimMissions.map(m => [m.key, m.condition ?? null, m.rewards])).toEqual([
			['fiesta', null, [xp(80), gold(3000)]],
			['mcrame', 'mission(fiesta)', [xp(40), gold(1000)]],
			['alcool', 'mission(fiesta)', [xp(40), gold(1000)]],
			['minuit', 'mission(mcrame)+mission(alcool)', [xp(20)]],
			['magne', 'mission(minuit)', [xp(100), gold(1000)]]
		]);
		expect(missionList.filter(m => m.group === ALZAIM_MISSION_GROUP)).toEqual(alzaimMissions);
	});

	it('cada misión sigue los pasos del original y se entrega a Al en la Casa de Papy José', () => {
		expect(route('fiesta')).toEqual([
			'ir marche',
			'hablar isabella',
			'ir dnv',
			'hablar infirmiere',
			'ir fosslv',
			'hablar shaman',
			'ir vener',
			'hablar baobabe',
			'ir gorges',
			'hablar spelele',
			'ir auree',
			'hablar hulot',
			'ir camp',
			'hablar dian',
			'volver papy'
		]);
		expect(route('mcrame')).toEqual([
			'ir rashpk',
			'hablar merguez',
			'hacer thieves',
			'combate 3 vol1',
			'hacer gang',
			'combate 7 vol1',
			'hablar merguez',
			'volver papy'
		]);
		expect(route('alcool')).toEqual([
			'ir fountj',
			'hacer water',
			'ir fosslv',
			'hablar shaman',
			'dar 3 silex_taille',
			'hacer syrup',
			'ir (oculto) gorges',
			'hablar spelele',
			'excavar gorges',
			'volver papy'
		]);
		expect(route('minuit')).toEqual(['hacer party', 'esperar 3600 s', 'volver papy']);
		expect(route('magne')).toEqual(['ir dnv', 'combate 2 rapac2', 'volver papy']);
	});

	it('los ingredientes y los monstruos existen', () => {
		expect(Object.values(ingredientList).some(ingredient => ingredient.name === 'silex_taille')).toBe(true);
		expect([monsterByKey.vol1.level, monsterByKey.vol1.hp]).toEqual([35, 50]);
		expect([monsterByKey.rapac2.level, monsterByKey.rapac2.hp]).toEqual([25, 115]);
	});
});

describe('Al Zeimuera en la Casa de Papy José (dialogs/alzaimeur.xml)', () => {
	it('sale al terminar la búsqueda, con la función malzaim, y abre su lista de misiones', () => {
		const al = byId.get('al_zaimeur_missions')!;
		expect(JSON.stringify(al.cond)).toBe(cond('scenario(alzaim,19)+(active(malzaim)|admin())'));
		expect([al.place, al.pnj!.gfx, al.pnj!.background]).toEqual([PlaceEnum.PAPY_JOE, 'al_zaimeur', '2']);
		expect(al.phases.bu!.special).toEqual([{ type: 'missions', group: ALZAIM_MISSION_GROUP }]);
		expect(NPC_MISSION_LISTS.get(ALZAIM_MISSION_GROUP)).toEqual({
			group: ALZAIM_MISSION_GROUP,
			missionKeys: ['fiesta', 'mcrame', 'alcool', 'minuit', 'magne'],
			npcNameKey: 'npc.alzaim.names.al',
			places: [PlaceEnum.PAPY_JOE]
		});
	});

	it('cuenta más de una misión solo mientras no se ha dado el primer paso', () => {
		for (const [mission, first] of [
			['fiesta', 'oui'],
			['mcrame', 'hum'],
			['alcool', 'al']
		] as const) {
			const talk = byId.get(`al_zaimeur_${mission}`)!;
			expect(talk.inject).toEqual([{ dialogId: 'al_zaimeur_missions', phaseId: 'begin', linkIds: [first] }]);
			for (const link of Object.values(talk.links)) {
				expect(JSON.stringify(link.cond), `${mission}:${link.id}`).toBe(cond(`curmission(${mission},0)`));
			}
		}
		expect(byId.get('al_zaimeur_mcrame')!.phases.go).toMatchObject({ fast: true, pnj: { frame: 'dodo' } });
		expect(byId.get('al_zaimeur_alcool')!.phases.rhon!.pnj).toEqual({ frame: 'dodo' });
		expect(dialogDefinitions.filter(d => d.id.startsWith('al_zaimeur_'))).toEqual(alzaimMissionDialogs);
	});
});

describe('Misiones de Al Zeimuera — textos', () => {
	it('todos los textos existen en los cuatro idiomas', () => {
		const localesDir = join(dirname(fileURLToPath(import.meta.url)), '../../../../../app/client/src/i18n/locales');
		const keys = new Set<string>(['missions.goals.dig']);
		for (const dialog of alzaimMissionDialogs) {
			keys.add(dialog.name);
			for (const phase of Object.values(dialog.phases)) if (phase.text) keys.add(phase.text);
			for (const link of Object.values(dialog.links)) keys.add(link.text);
		}
		for (const m of alzaimMissions) {
			for (const key of [m.nameKey, m.beginKey, m.endKey]) keys.add(key);
			for (const goal of m.goals) {
				if (goal.type === 'TALK') keys.add(goal.nameKey).add(goal.textKey);
				if (goal.type === 'ACTION') keys.add(goal.nameKey).add(goal.descriptionKey);
				if (goal.type === 'VALIDATE' || goal.type === 'USE_INGREDIENT') keys.add(goal.nameKey);
				if (goal.type === 'DIG') keys.add(goal.messageKey);
				if (goal.type === 'FIGHT_ACTION') {
					keys.add(goal.fightAction.nameKey);
					for (const monster of goal.fightAction.monsterKeys ?? []) keys.add(`fight.monster.${monster}`);
				}
			}
		}
		for (const lang of ['ES', 'EN', 'FR', 'DE']) {
			const json = JSON.parse(readFileSync(join(localesDir, `${lang}.json`), 'utf8'));
			const get = (key: string) => key.split('.').reduce((node, part) => node?.[part], json);
			const missing = [...keys].filter(key => typeof get(key) !== 'string' || !get(key));
			expect(missing, lang).toEqual([]);
			expect(get('missions.goals.dig'), lang).toContain('{place}');
		}
	});
});
