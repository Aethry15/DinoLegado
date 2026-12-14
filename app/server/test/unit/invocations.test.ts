import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { Condition } from '@dinorpg/core/models/conditions/conditions.js';
import { matchesRaceCondition, raceIdsByConditionKey } from '@dinorpg/core/models/conditions/raceConditionKeys.js';
import { dialogDefinitions } from '@dinorpg/core/models/dialogs/data/index.js';
import { invocationDialogs } from '@dinorpg/core/models/dialogs/data/invoc.dialog.js';
import type { RuntimeDialog } from '@dinorpg/core/models/dialogs/dialogRuntime.js';
import { RaceEnum } from '@dinorpg/core/models/enums/Race.js';
import { SkillType } from '@dinorpg/core/models/enums/SkillType.js';
import { SkillVisualEffect } from '@dinorpg/core/models/enums/SkillVisualEffect.js';
import { scenarioList } from '@dinorpg/core/models/scenarios/scenarioList.js';
import { Skill, skillList } from '@dinorpg/core/models/skills/skillList.js';
import { describe, expect, it, vi } from 'vitest';

import { applyDialogInjections } from '../../src/Dialog/Controller/dialog.injection.js';
import { normalizeDialogs } from '../../src/Dialog/Controller/dialog.normalize.js';
import { validateDialogs } from '../../src/Dialog/Controller/dialog.validation.js';
import { unlockSkillsFrom } from '../../src/Level/Controller/unlockSkillsFrom.controller.js';

vi.mock('../../src/prisma.js', () => ({ prisma: {} }));

const INVOCATEUR = skillList[Skill.INVOCATEUR].id;
const LOCALES = ['ES', 'FR', 'EN', 'DE'] as const;

function loadRuntimeDialogs(): Map<string, RuntimeDialog> {
	const dialogs = normalizeDialogs(dialogDefinitions);
	applyDialogInjections(dialogs);
	validateDialogs(dialogs);
	return new Map(dialogs.map(dialog => [dialog.id, dialog]));
}

function readLocale(locale: string): Record<string, unknown> {
	const file = fileURLToPath(new URL(`../../../client/src/i18n/locales/${locale}.json`, import.meta.url));
	return JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
}

function translate(locale: Record<string, unknown>, key: string): unknown {
	return key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], locale);
}

function collectRaceKeys(condition: Condition | undefined | null, keys: string[] = []): string[] {
	if (!condition) return keys;
	if (condition.type === 'race') keys.push(condition.key);
	if ('left' in condition) collectRaceKeys(condition.left as Condition, keys);
	if ('right' in condition) collectRaceKeys(condition.right as Condition, keys);
	if ('condition' in condition) collectRaceKeys(condition.condition as Condition, keys);
	return keys;
}

/** Las invocaciones de los Dinos: competencias de tipo I con efecto de invocación y raza (las de los monstruos no cuentan). */
const invocationSkills = Object.values(skillList).filter(
	skill => skill.type === SkillType.I && skill.visualEffect === SkillVisualEffect.INVOC && skill.raceId
);

describe('invocaciones', () => {
	it('cargan con el resto de diálogos: inyecciones y validación sin errores', () => {
		expect(() => loadRuntimeDialogs()).not.toThrow();
	});

	it('el Maestro Zenit ofrece el despertar dentro de su conversación habitual', () => {
		const zenit = loadRuntimeDialogs().get('maitrZenit')!;
		expect(zenit.phases.begin.next).toContain('invoc_zenit_suite');
		const link = zenit.links.invoc_zenit_suite;
		expect(link.target).toBe('invoc_zenit_suite');
		const lastScenarioEffect = Object.values(zenit.phases)
			.flatMap(phase => phase.effects)
			.find(effect => effect.type === 'scenario' && effect.scenario === 'invoc');
		expect(lastScenarioEffect).toEqual({ type: 'scenario', scenario: 'invoc', phase: 1 });
	});

	it('hay un NPC por raza, y cada uno enseña Invocador una sola vez', () => {
		const raceDialogs = invocationDialogs.filter(dialog => dialog.id !== 'invoc_zenit');
		expect(raceDialogs).toHaveLength(20);
		const races = raceDialogs.map(dialog => collectRaceKeys(dialog.cond));
		for (const keys of races) expect(keys).toHaveLength(1);
		expect(new Set(races.flat()).size).toBe(20);
		expect(races.flat()).not.toContain('quetzu');
		for (const dialog of raceDialogs) {
			const grants = Object.values(dialog.phases).flatMap(phase => phase.effects ?? []);
			expect(grants.filter(effect => effect.type === 'skill' && effect.skillid === INVOCATEUR)).toHaveLength(1);
			// La opción de entrada (inyectada, o la del saludo propio) solo aparece si el Dino aún no tiene Invocador.
			const entryIds = dialog.inject?.[0]?.linkIds ?? dialog.phases.begin.next ?? [];
			const learning = entryIds
				.map(id => dialog.links[id])
				.find(link => link.target in dialog.phases && link.id !== 'no' && link.id !== 'elle');
			expect(learning?.cond).toEqual({ type: 'not', condition: { type: 'skill', key: String(INVOCATEUR) } });
		}
	});

	it('cada invocación que pide Invocador tiene un NPC para todas sus razas; Quetzalcoatl no lo pide', () => {
		const coveredRaces = new Set(
			invocationDialogs.flatMap(dialog => collectRaceKeys(dialog.cond)).flatMap(key => raceIdsByConditionKey[key])
		);
		for (const skill of invocationSkills) {
			if (skill.id === skillList[Skill.QUETZACOATL].id) {
				expect(skill.unlockedFrom).toEqual([Skill.FOUDRE]);
				continue;
			}
			expect(skill.unlockedFrom).toContain(Skill.INVOCATEUR);
			for (const raceId of skill.raceId!) expect(coveredRaces.has(raceId)).toBe(true);
		}
		expect(invocationSkills).toHaveLength(21);
	});

	it('el Vulcain pide lo mismo que en el original: Coulée de Lave, Crocs-Diamant e Invocador', () => {
		expect(skillList[Skill.VULCAIN].unlockedFrom).toEqual([
			Skill.COULEE_DE_LAVE,
			Skill.CROCS_DIAMANT,
			Skill.INVOCATEUR
		]);
	});

	it('todos los textos existen en los cuatro idiomas', () => {
		const keys = new Set<string>(['scenarios.invoc.name', 'npc.invoc.names.isabella']);
		for (const dialog of invocationDialogs) {
			keys.add(dialog.name);
			for (const phase of Object.values(dialog.phases)) keys.add(phase.text);
			for (const link of Object.values(dialog.links)) keys.add(link.text);
		}
		for (const name of LOCALES) {
			const locale = readLocale(name);
			const missing = [...keys].filter(key => typeof translate(locale, key) !== 'string' || !translate(locale, key));
			expect(missing, `${name}: ${missing.join(', ')}`).toEqual([]);
		}
	});

	it('ningún texto en español quedó en inglés ni en francés', () => {
		const texts = JSON.stringify(translate(readLocale('ES'), 'npc.invoc'));
		expect(texts).not.toMatch(/\b(the|your|vous|votre)\b/i);
	});

	it('los textos no llevan marcas de formato: la página de diálogos las mostraría tal cual', () => {
		for (const name of LOCALES) {
			const texts = JSON.stringify(translate(readLocale(name), 'npc.invoc'));
			expect(texts, name).not.toMatch(/[*_]/);
		}
	});

	it('el escenario invoc va de 0 (hablar con Zenit) a 1 (despertar)', () => {
		expect(scenarioList.invoc).toMatchObject({ key: 'invoc', maxProgression: 1 });
		const sids = Object.values(scenarioList).map(scenario => scenario.sid);
		expect(new Set(sids).size).toBe(sids.length);
	});
});

describe('condición race(...) de los diálogos', () => {
	it('reconoce las claves del original, con las razas demonio incluidas', () => {
		expect(matchesRaceCondition('casti', RaceEnum.CASTIVORE)).toBe(true);
		expect(matchesRaceCondition('mouef', RaceEnum.MOUEFFE_DEMON)).toBe(true);
		expect(matchesRaceCondition('mouef', RaceEnum.PIGMOU)).toBe(false);
		expect(matchesRaceCondition('TRICE', RaceEnum.TRICERAGNON)).toBe(true);
	});

	it('falla con una clave desconocida en lugar de ocultar una errata', () => {
		expect(() => matchesRaceCondition('rokky', RaceEnum.ROCKY)).toThrow(/Unknown race key/);
	});
});

describe('unlockSkillsFrom (Invocador recibido de un NPC)', () => {
	function fakeDb(raceId: number, skills: number[], unlockable: number[] = []) {
		const createMany = vi.fn();
		return {
			createMany,
			db: {
				dinoz: {
					findUnique: vi.fn().mockResolvedValue({
						raceId,
						skills: skills.map(skillId => ({ skillId })),
						unlockableSkills: unlockable.map(skillId => ({ skillId }))
					})
				},
				dinozSkillsUnlockable: { createMany }
			} as never
		};
	}

	it('desbloquea la invocación de su raza si ya tiene las otras competencias', async () => {
		const golem = skillList[Skill.GOLEM];
		const { db, createMany } = fakeDb(RaceEnum.ROCKY, [...golem.unlockedFrom!]);
		await expect(unlockSkillsFrom(7, INVOCATEUR, db)).resolves.toEqual([golem.id]);
		expect(createMany).toHaveBeenCalledWith({ data: [{ skillId: golem.id, dinozId: 7 }] });
	});

	it('no desbloquea nada si faltan competencias, si es otra raza o si ya estaba desbloqueada', async () => {
		const golem = skillList[Skill.GOLEM];
		const missing = fakeDb(RaceEnum.ROCKY, [Skill.INVOCATEUR, Skill.FISSION_ELEMENTAIRE]);
		await expect(unlockSkillsFrom(7, INVOCATEUR, missing.db)).resolves.toEqual([]);
		const otherRace = fakeDb(RaceEnum.WINKS, [...golem.unlockedFrom!]);
		await expect(unlockSkillsFrom(7, INVOCATEUR, otherRace.db)).resolves.toEqual([]);
		const already = fakeDb(RaceEnum.ROCKY, [...golem.unlockedFrom!], [golem.id]);
		await expect(unlockSkillsFrom(7, INVOCATEUR, already.db)).resolves.toEqual([]);
		expect(missing.createMany).not.toHaveBeenCalled();
		expect(otherRace.createMany).not.toHaveBeenCalled();
		expect(already.createMany).not.toHaveBeenCalled();
	});
});
