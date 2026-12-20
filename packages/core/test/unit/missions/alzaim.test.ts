import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { alzaimDialogs } from '../../../src/models/dialogs/data/alzaim.dialog.js';
import { dialogDefinitions } from '../../../src/models/dialogs/data/index.js';
import type { DialogDefinition } from '../../../src/models/dialogs/dialog.js';
import { Item } from '../../../src/models/items/itemList.js';
import { monsterByKey } from '../../../src/models/monster/monsterKeyMap.js';
import {
	ALZAIM_SCENARIO_KEY,
	ALZAIM_SCENARIO_STEPS as STEP,
	ALZAIM_TICTAC_REWARD
} from '../../../src/models/scenarios/data/alzaimScenario.js';
import { scenarioList } from '../../../src/models/scenarios/scenarioList.js';
import { parseCondition } from '../../../src/models/utils/conditions/parseConditions.js';

const byId = new Map(alzaimDialogs.map(dialog => [dialog.id, dialog]));
const dialog = (id: string) => byId.get(id)!;
const cond = (source: string) => JSON.stringify(parseCondition(source));
const scenarioEffects = (d: DialogDefinition) =>
	Object.values(d.phases).flatMap(phase =>
		(phase.effects ?? []).flatMap(effect =>
			effect.type === 'scenario' && effect.scenario === ALZAIM_SCENARIO_KEY
				? [{ phase: phase.id, step: effect.phase }]
				: []
		)
	);

describe('Búsqueda del Mahamuti — escenario alzaim (alzaimeur.xml)', () => {
	it('registra el escenario con un sid propio y el final en el paso 19', () => {
		expect(scenarioList.alzaim.key).toBe(ALZAIM_SCENARIO_KEY);
		expect(scenarioList.alzaim.maxProgression).toBe(STEP.DONE);
		const sids = Object.values(scenarioList).map(scenario => scenario.sid);
		expect(new Set(sids).size).toBe(sids.length);
	});

	it('los diálogos cubren todos los pasos salvo las dos excavaciones (1→2 y 9→10)', () => {
		const steps = new Set(alzaimDialogs.flatMap(d => scenarioEffects(d).map(e => e.step)));
		const expected = Array.from({ length: STEP.DONE }, (_, i) => i + 1).filter(
			s => s !== STEP.PHOTO_FOUND && s !== STEP.SALT_TO_SWAMP
		);
		expect([...steps].sort((a, b) => a - b)).toEqual(expected);
		// Cada conversación avanza exactamente un paso, y desde el paso anterior. Solo dos no avanzan:
		// el consejo del Guía Michel (paso 1) y el aviso de Papy José si se vuelve antes de las 2 horas.
		const noStep = new Set(['alzaim_guide', 'alzaim_papy_too_early']);
		expect(alzaimDialogs.filter(d => scenarioEffects(d).length === 0).map(d => d.id)).toEqual([...noStep]);
		for (const d of alzaimDialogs.filter(d => !noStep.has(d.id))) {
			const effects = scenarioEffects(d);
			expect(effects, d.id).toHaveLength(1);
			expect(JSON.stringify(d.cond), d.id).toContain(`"key":"alzaim","progression":${effects[0]!.step - 1},`);
		}
	});

	it('solo empieza con la Llave de Sylvanegra, las misiones de Papy José (kilcoq) y la función activa', () => {
		expect(JSON.stringify(dialog('alzaim_papy_start').cond)).toBe(
			cond('(admin()|active(alzaim))+fx(sylkey)+mission(kilcoq)+scenario(alzaim,0)')
		);
	});

	it('los avances van en la última fase (la condición del diálogo se comprueba en cada respuesta)', () => {
		for (const d of alzaimDialogs) {
			for (const { phase } of scenarioEffects(d)) {
				if (d.id === 'alzaim_papy_reward') continue;
				expect(d.phases[phase]!.next ?? [], `${d.id}:${phase}`).toEqual([]);
			}
		}
	});

	it('las conversaciones inyectadas llevan la condición del paso en todas sus respuestas', () => {
		const hosts = new Set(dialogDefinitions.map(d => d.id));
		for (const d of alzaimDialogs.filter(d => d.inject?.length)) {
			for (const injection of d.inject!) expect(hosts.has(injection.dialogId), injection.dialogId).toBe(true);
			for (const link of Object.values(d.links)) expect(link.cond, `${d.id}:${link.id}`).toBeDefined();
		}
		expect(dialogDefinitions.filter(d => d.id.startsWith('alzaim_'))).toHaveLength(alzaimDialogs.length);
	});

	it('2 horas reales de espera en el paso 13, con aviso si se vuelve antes', () => {
		expect(JSON.stringify(dialog('alzaim_papy_wait').cond)).toBe(cond('scenario(alzaim,13)+(admin()|swait(alzaim,2))'));
		expect(JSON.stringify(dialog('alzaim_papy_too_early').cond)).toBe(
			cond('scenario(alzaim,13)+!admin()+!swait(alzaim,2)')
		);
		expect(scenarioEffects(dialog('alzaim_papy_too_early'))).toEqual([]);
	});

	it('Calaveri solo habla del accidente con el Recuerdo de Calaveri', () => {
		expect(JSON.stringify(dialog('alzaim_skully').cond)).toBe(cond('scenario(alzaim,14)+fx(skull)'));
	});

	it('el Rapacarapace (nivel 40, 150 PV): solo la victoria avanza al paso 18', () => {
		const fight = dialog('alzaim_fight');
		expect(fight.phases.fight!.special).toEqual([{ type: 'fightGroup', monsters: ['rapaca'], friends: [] }]);
		expect(scenarioEffects(fight)).toEqual([{ phase: 'fight_win', step: STEP.REWARD }]);
		const rapaca = monsterByKey.rapaca;
		expect([rapaca.level, rapaca.hp, rapaca.elements.air]).toEqual([40, 150, 23]);
	});

	it('6 tickets Taque enteros, una sola vez: en la misma fase que el paso 19 y solo desde el paso 18', () => {
		const reward = dialog('alzaim_papy_reward');
		expect(reward.phases.cadeau!.effects).toEqual([
			{ type: 'giveItem', itemId: Item.TICTAC_TICKET, count: ALZAIM_TICTAC_REWARD, ignoreLimit: true },
			{ type: 'scenario', scenario: ALZAIM_SCENARIO_KEY, phase: STEP.DONE }
		]);
		expect(ALZAIM_TICTAC_REWARD).toBe(6);
		expect(JSON.stringify(reward.links.cadeau!.cond)).toBe(cond('scenario(alzaim,18)'));
		for (const id of ['joie', 'end', 'end2']) {
			expect(JSON.stringify(reward.links[id]!.cond), id).toBe(cond('scenario(alzaim,19)'));
		}
	});

	it('el Vendedor de vino y Jovebozé no salen repetidos', () => {
		expect(JSON.stringify(dialog('alzaim_wine_seller').cond)).toBe(cond('scenario(alzaim,4)+!scenario(clinik,3)'));
		expect(dialog('alzaim_wine_seller_clinic').inject).toEqual([
			{ dialogId: 'clinic_wine_seller', phaseId: 'begin', linkIds: ['vente'] }
		]);
		expect(JSON.stringify(dialog('alzaim_joveboze').cond)).toBe(cond('scenario(alzaim,8)+!fx(jvbz)'));
		expect(dialog('alzaim_joveboze_inject').inject).toEqual([
			{ dialogId: 'joveboze', phaseId: 'begin', linkIds: ['poiss'] }
		]);
	});
});

describe('Búsqueda del Mahamuti — textos', () => {
	it('todos los textos existen en los cuatro idiomas, con la pista del siguiente paso', () => {
		const localesDir = join(dirname(fileURLToPath(import.meta.url)), '../../../../../app/client/src/i18n/locales');
		const keys = new Set<string>([
			'scenarios.alzaim.name',
			'scenarios.alzaim.texts.dig_photo',
			'scenarios.alzaim.texts.dig_salt'
		]);
		for (const d of alzaimDialogs) {
			keys.add(d.name);
			for (const phase of Object.values(d.phases)) {
				if (phase.text) keys.add(phase.text);
				if (phase.name) keys.add(phase.name);
			}
			for (const link of Object.values(d.links)) keys.add(link.text);
		}
		const nextStep = { ES: 'Siguiente paso: ', EN: 'Next step: ', FR: 'Prochaine étape : ', DE: 'Nächster Schritt: ' };
		for (const lang of ['ES', 'EN', 'FR', 'DE'] as const) {
			const json = JSON.parse(readFileSync(join(localesDir, `${lang}.json`), 'utf8'));
			const get = (key: string) => key.split('.').reduce((node, part) => node?.[part], json);
			for (const key of keys) expect(get(key), `${lang} ${key}`).toBeTruthy();
			// El último texto de cada paso dice adónde ir.
			for (const d of alzaimDialogs) {
				for (const { phase } of scenarioEffects(d)) {
					if (d.id === 'alzaim_papy_reward') continue;
					expect(get(d.phases[phase]!.text), `${lang} ${d.id}:${phase}`).toContain(nextStep[lang]);
				}
			}
		}
	});
});
