import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
	FMEDAL_FRAGMENTS,
	FMEDAL_WRONG_PLACES,
	fmedalDialogs
} from '../../../src/models/dialogs/data/fmedal.dialog.js';
import { dialogDefinitions } from '../../../src/models/dialogs/data/index.js';
import type { DialogDefinition } from '../../../src/models/dialogs/dialog.js';
import { DinozStatusId } from '../../../src/models/dinoz/statusList.js';
import { PlaceEnum } from '../../../src/models/enums/PlaceEnum.js';
import { ingredientList } from '../../../src/models/ingredients/ingredientList.js';
import { itemList } from '../../../src/models/items/itemList.js';
import { missionList } from '../../../src/models/missions/data/index.js';
import { rhubarbeMissions } from '../../../src/models/missions/data/rhubarbe.missions.js';
import { NPC_MISSION_LISTS } from '../../../src/models/missions/npcMissionRewards.js';
import { monsterByKey } from '../../../src/models/monster/monsterKeyMap.js';
import { placeListv2 } from '../../../src/models/place/placeListv2.js';
import {
	FMEDAL_SCENARIO_KEY,
	FMEDAL_SCENARIO_STEPS as STEP,
	FMEDAL_WINE_TAG
} from '../../../src/models/scenarios/data/fmedalScenario.js';
import { scenarioList } from '../../../src/models/scenarios/scenarioList.js';
import { parseCondition } from '../../../src/models/utils/conditions/parseConditions.js';

const byId = new Map(fmedalDialogs.map(dialog => [dialog.id, dialog]));
const dialog = (id: string) => byId.get(id)!;
const cond = (source: string) => JSON.stringify(parseCondition(source));
const scenarioEffects = (d: DialogDefinition) =>
	Object.values(d.phases).flatMap(phase =>
		(phase.effects ?? []).flatMap(effect =>
			effect.type === 'scenario' && effect.scenario === FMEDAL_SCENARIO_KEY
				? [{ phase: phase.id, step: effect.phase }]
				: []
		)
	);

describe('Medallón de tres ojos — escenario fmedal (medalquest.xml)', () => {
	it('registra el escenario con un sid propio y el final en el paso 15', () => {
		expect(scenarioList.fmedal.maxProgression).toBe(STEP.INITIATION);
		const sids = Object.values(scenarioList).map(scenario => scenario.sid);
		expect(new Set(sids).size).toBe(sids.length);
		const ids = dialogDefinitions.map(d => d.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it('las conversaciones cubren los 15 pasos', () => {
		const steps = new Set(fmedalDialogs.flatMap(d => scenarioEffects(d).map(e => e.step)));
		expect([...steps].sort((a, b) => a - b)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
	});

	it('los avances van en la última fase, salvo entregar los fragmentos (la herrera sigue en el paso 9)', () => {
		for (const d of fmedalDialogs) {
			for (const { phase } of scenarioEffects(d)) {
				if (phase === 'frag') continue;
				expect(d.phases[phase]!.next ?? [], `${d.id}:${phase}`).toEqual([]);
			}
		}
	});

	it('las respuestas de una fase existen y llevan a una fase que existe', () => {
		for (const d of fmedalDialogs) {
			for (const phase of Object.values(d.phases))
				for (const id of phase.next ?? []) expect(d.links[id], `${d.id}:${phase.id}→${id}`).toBeDefined();
			for (const link of Object.values(d.links))
				expect(d.phases[link.target ?? link.id], `${d.id}:${link.id}`).toBeDefined();
		}
	});

	it('las conversaciones inyectadas llevan la condición del paso en todas sus respuestas', () => {
		const hosts = new Set(dialogDefinitions.map(d => d.id));
		for (const d of fmedalDialogs.filter(d => d.inject?.length)) {
			for (const injection of d.inject!) expect(hosts.has(injection.dialogId), injection.dialogId).toBe(true);
			for (const link of Object.values(d.links)) expect(link.cond, `${d.id}:${link.id}`).toBeDefined();
		}
	});

	it('empieza con Pistache tras Caushemesh y con la función activa', () => {
		expect(JSON.stringify(dialog('fmedal_pistache').links.bored!.cond)).toBe(
			cond('(admin()|active(fmedal))+scenario(caush,44+)+scenario(fmedal,0)')
		);
	});

	it('la herrera pide los 7 fragmentos, gasta uno de cada uno y cobra 10 000 una sola vez', () => {
		for (const id of ['fmedal_forge', 'fmedal_forge_broken']) {
			const forge = dialog(id);
			const frag = JSON.stringify(forge.links.frag!.cond);
			for (const item of FMEDAL_FRAGMENTS) expect(frag, id).toContain(`"${itemList[item].name}"`);
			expect(forge.phases.frag!.special).toEqual(
				FMEDAL_FRAGMENTS.map(item => ({ type: 'useItem', itemId: itemList[item].itemId, count: 1 }))
			);
			expect(forge.phases.sou!.special).toEqual([{ type: 'useGold', amount: 10000 }]);
			expect(JSON.stringify(forge.links.sou!.cond)).toBe(cond('scenario(fmedal,9)'));
			expect(forge.phases.collect!.effects).toEqual([
				{ type: 'collection', collection: 'fmedal' },
				{ type: 'scenario', scenario: 'fmedal', phase: 11 }
			]);
		}
		// Quien dejó la conversación tras entregar los fragmentos puede pagar después.
		expect(dialog('fmedal_forge').phases.begin!.next).toContain('sou');
	});

	it('el vino solo abre el portal en el Puesto de Guardia; en los otros 12 lugares se gasta', () => {
		expect(FMEDAL_WRONG_PLACES).toHaveLength(12);
		const right = dialog('fmedal_pour_right');
		expect(right.place).toBe(PlaceEnum.POSTE_DE_GARDE);
		expect(right.phases.so!.effects).toEqual([
			{ type: 'removeTag', name: FMEDAL_WINE_TAG },
			{ type: 'scenario', scenario: 'fmedal', phase: 13 }
		]);
		const wrong = fmedalDialogs.filter(d => d.id.startsWith('fmedal_pour_wrong_'));
		expect(wrong.map(d => d.place)).not.toContain(PlaceEnum.POSTE_DE_GARDE);
		for (const d of wrong) expect(d.phases.so!.effects).toEqual([{ type: 'removeTag', name: FMEDAL_WINE_TAG }]);
	});

	it('el portal, el templo y la bajada se abren en el paso 13', () => {
		expect(JSON.stringify(placeListv2[PlaceEnum.TEMPLE].condition)).toBe(cond('scenario(fmedal,13+)'));
		expect(JSON.stringify(placeListv2[PlaceEnum.GO_TO_VOIE_TEMPLE_CELESTE].condition)).toBe(
			cond('scenario(fmedal,13+)')
		);
		expect(dialog('fmedal_broc').phases.yahoo!.effects).toEqual([
			{ type: 'moveRandom', places: [PlaceEnum.TEMPLE], all: true }
		]);
	});

	it('Rhubarbapapa: solo la victoria avanza, y rompe el límite en el nivel 60 tras la iniciación', () => {
		const awaken = dialog('fmedal_awaken');
		expect(awaken.phases.fight!.special).toEqual([{ type: 'fightGroup', monsters: ['rhubar'], friends: [] }]);
		expect(scenarioEffects(awaken)).toEqual([{ phase: 'fight_win', step: STEP.INITIATION }]);
		const { level, hp, xp, bonus_attack, bonus_defense } = monsterByKey.rhubar;
		expect([level, hp, xp, bonus_attack, bonus_defense]).toEqual([75, 1200, 800, 100, 120]);
		const limit = dialog('fmedal_limit');
		expect(JSON.stringify(limit.cond)).toBe(cond('mission(rhuba)+!fx(lvlup2)'));
		expect(limit.phases.up!.effects).toEqual([{ type: 'effect', effect: 'lvlup2' }]);
		for (const id of ['oui', 'up']) expect(JSON.stringify(limit.links[id]!.cond), id).toBe(cond('level(60)'));
		expect(DinozStatusId.BROKEN_LIMIT_2).toBe(51);
	});
});

describe('Iniciación de Rhubarbapapa — misiones rhubar (rhubarbe.xml)', () => {
	it('las seis misiones van en cadena y terminan en el templo', () => {
		expect(rhubarbeMissions.map(m => [m.key, m.condition])).toEqual([
			['rhub1', 'level(30)'],
			['rhub2', 'mission(rhub1)+level(40)'],
			['rhub3', 'mission(rhub2)+collec(magnet)+level(50)'],
			['rhub4', 'mission(rhub3)+level(50)'],
			['rhub5', 'mission(rhub4)+level(50)'],
			['rhuba', 'mission(rhub5)+level(50)']
		]);
		for (const m of rhubarbeMissions)
			expect(m.goals.at(-1), m.key).toMatchObject({ type: 'VALIDATE', place: PlaceEnum.TEMPLE });
		expect(missionList.filter(m => m.group === 'rhubar')).toHaveLength(6);
		expect(NPC_MISSION_LISTS.get('rhubar')).toMatchObject({ places: [PlaceEnum.TEMPLE] });
	});

	it('ningún objetivo «ir a» apunta al templo: allí se llega volando y no se cumpliría', () => {
		for (const m of rhubarbeMissions)
			expect(
				m.goals.some(g => g.type === 'AT' && g.place === PlaceEnum.TEMPLE),
				m.key
			).toBe(false);
	});

	it('la meditación dura 10 horas reales', () => {
		expect(rhubarbeMissions[4]!.goals).toContainEqual({ type: 'WAIT', duration: 36000 });
	});

	it('los objetos que pide y los premios existen', () => {
		const items = new Set<string>(Object.values(itemList).map(i => i.name));
		const ingredients = new Set<string>(Object.values(ingredientList).map(i => i.name));
		const asked = rhubarbeMissions[3]!.goals.flatMap(g => (g.type === 'USE_ITEM' ? [g.itemKey] : []));
		expect(asked).toHaveLength(10);
		for (const key of asked) expect(items.has(key), key).toBe(true);
		for (const m of rhubarbeMissions)
			for (const r of m.rewards)
				if (r.type === 'INGREDIENT') expect(ingredients.has(r.ingredientKey), r.ingredientKey).toBe(true);
		const tickets = rhubarbeMissions.flatMap(m =>
			m.rewards.flatMap(r => (r.type === 'TREASURE_TICKET' ? r.value : []))
		);
		expect(tickets).toEqual([20, 30, 50]);
	});
});

describe('Templo Celeste — textos y dibujos', () => {
	const client = join(dirname(fileURLToPath(import.meta.url)), '../../../../../app/client');

	it('todos los textos existen en los cuatro idiomas', () => {
		const keys = new Set<string>(['scenarios.fmedal.name', 'missions.rewardDisplay.treasureTicket']);
		const add = (value: unknown): void => {
			if (typeof value === 'string' && /^(npc|missions)\./.test(value)) keys.add(value);
			else if (value && typeof value === 'object') Object.values(value).forEach(add);
		};
		add(fmedalDialogs);
		add(rhubarbeMissions);
		for (const place of ['temple', 'godw', 'portal']) keys.add(`place.name.${place}`);
		for (const lang of ['ES', 'EN', 'FR', 'DE']) {
			const json = JSON.parse(readFileSync(join(client, `src/i18n/locales/${lang}.json`), 'utf8'));
			const get = (key: string) => key.split('.').reduce((node, part) => node?.[part], json);
			for (const key of keys) expect(get(key), `${lang} ${key}`).toBeTruthy();
		}
	});

	it('todos los retratos existen', () => {
		for (const d of fmedalDialogs)
			for (const pnj of [d.pnj, ...Object.values(d.phases).map(p => p.pnj)])
				if (pnj?.gfx) expect(existsSync(join(client, `public/swf/${pnj.gfx}.swf`)), `${d.id}: ${pnj.gfx}`).toBe(true);
	});
});
