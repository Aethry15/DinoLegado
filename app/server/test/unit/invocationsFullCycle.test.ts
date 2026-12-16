/**
 * Ciclo completo de cada invocación, raza por raza:
 * 1. su NPC ofrece la opción y la conversación termina dando Invocador;
 * 2. con Invocador y las otras competencias, la invocación queda desbloqueada y luego se puede aprender;
 * 3. en combate se elige, se ejecuta y solo se puede usar una vez.
 */
import { raceIdsByConditionKey } from '@dinorpg/core/models/conditions/raceConditionKeys.js';
import { dialogDefinitions } from '@dinorpg/core/models/dialogs/data/index.js';
import { invocationDialogs } from '@dinorpg/core/models/dialogs/data/invoc.dialog.js';
import type { RuntimeDialog } from '@dinorpg/core/models/dialogs/dialogRuntime.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { RaceEnum } from '@dinorpg/core/models/enums/Race.js';
import { SkillType } from '@dinorpg/core/models/enums/SkillType.js';
import { SkillVisualEffect } from '@dinorpg/core/models/enums/SkillVisualEffect.js';
import { FightStatus } from '@dinorpg/core/models/fight/fightStatus.js';
import { Monster, monsterList } from '@dinorpg/core/models/monster/monsterList.js';
import type { SkillDetails } from '@dinorpg/core/models/skills/skillDetails.js';
import { Skill, skillList } from '@dinorpg/core/models/skills/skillList.js';
import { describe, expect, it, vi } from 'vitest';

import { Role } from '../../../prisma/index.js';
import type { DialogContext } from '../../src/Dialog/Controller/dialog.context.js';
import { applyDialogInjections } from '../../src/Dialog/Controller/dialog.injection.js';
import { normalizeDialogs } from '../../src/Dialog/Controller/dialog.normalize.js';
import { validateDialogs } from '../../src/Dialog/Controller/dialog.validation.js';
import { unlockSkillsFrom } from '../../src/Level/Controller/unlockSkillsFrom.controller.js';
import { checkDialogCondition } from '../../src/utils/conditions/checkDialogCondition.js';
import { getLearnableSkills } from '../../src/utils/dinoz/level.mapper.js';
import { MONSTER_FIGHT_RULES } from '../../src/utils/fight/fight.mapper.js';
import { activateSkill, addStatus, randomlyGetSkill } from '../../src/utils/fight/fightMethods.js';
import type { DetailedFight } from '../../src/utils/fight/generateFight.js';
import { initializeMonster } from '../../src/utils/fight/getFighters.js';
import { mulberry32 } from '../../src/utils/prng.js';

vi.mock('../../src/prisma.js', () => ({ prisma: {} }));

const INVOCATEUR = skillList[Skill.INVOCATEUR].id;

const runtimeDialogs = (() => {
	const dialogs = normalizeDialogs(dialogDefinitions);
	applyDialogInjections(dialogs);
	validateDialogs(dialogs);
	return new Map(dialogs.map(dialog => [dialog.id, dialog]));
})();

/** Las 21 invocaciones de los Dinos. */
const invocations = Object.values(skillList).filter(
	skill => skill.type === SkillType.I && skill.visualEffect === SkillVisualEffect.INVOC && skill.raceId
);
const withNpc = invocations.filter(skill => skill.id !== Skill.QUETZACOATL);
const cases = (list: SkillDetails[]) =>
	list.flatMap(skill => skill.raceId!.map(raceId => [`${skill.name} (${RaceEnum[raceId]})`, skill, raceId] as const));

/** Cuenta que ya habló con el Maestro Zenit y terminó las historias que piden algunos NPC. */
function createContext(raceId: number, options: { awakened?: boolean; skillIds?: number[] } = {}): DialogContext {
	const scenario = (progression: number) => ({ progression, tracking: 0, updatedAt: new Date(2026, 0, 1) });
	return {
		user: {
			id: 'user-1',
			role: Role.PLAYER,
			lang: 'es',
			gold: 0,
			shopKeeper: false,
			scenarios: new Map([
				['invoc', scenario(options.awakened === false ? 0 : 1)],
				['magnet', scenario(13)],
				['clinik', scenario(8)],
				['kabuki', scenario(22)],
				['nimbao', scenario(42)],
				['nimba2', scenario(51)]
			]),
			items: new Map(),
			allDinozEquippedItemIds: new Set(),
			allDinozStatusIds: new Set(),
			ingredients: new Map(),
			effects: new Set(),
			tags: new Set(),
			collections: new Set(),
			userVars: new Map(),
			dinozCount: 1,
			stats: new Map()
		},
		dinoz: {
			id: 1,
			userId: 'user-1',
			placeId: PlaceEnum.DINOVILLE,
			raceId,
			level: 30,
			life: 100,
			maxLife: 100,
			statusIds: new Set(),
			skillIds: new Set(options.skillIds ?? []),
			itemIds: new Set(),
			currentMissionKey: null,
			currentMissionProgression: null,
			completedMissionKeys: new Set()
		},
		dialog: { id: 'test', place: PlaceEnum.DINOVILLE },
		world: {
			activeFeatures: new Set(['invoc']),
			activeEvents: new Set<string>(),
			completedClanActionKeys: new Set<string>()
		},
		now: new Date(2026, 0, 2)
	} as DialogContext;
}

/** Dónde ofrece cada NPC su opción de invocación: conversación anfitriona, fase y opción. */
function entryPoints(raceId: number) {
	const source = invocationDialogs.find(dialog => {
		const key = /race\(([a-z]+)\)/.exec(
			JSON.stringify(dialog.cond).replace(/"type":"race","key":"([a-z]+)"/, 'race($1)')
		);
		return key && raceIdsByConditionKey[key[1]!]!.includes(raceId);
	});
	if (!source) return [];
	if (!source.inject?.length) {
		const dialog = runtimeDialogs.get(source.id)!;
		return [{ dialog, phaseId: 'begin', linkId: 'il', ownCond: true }];
	}
	return source.inject.map(injection => ({
		dialog: runtimeDialogs.get(injection.dialogId)!,
		phaseId: injection.phaseId,
		linkId: `${source.id}_${injection.linkIds[0]}`,
		ownCond: false
	}));
}

/** ¿La opción se le muestra a este jugador? (condición de la opción y, si la conversación es propia, la suya). */
function isOffered(entry: ReturnType<typeof entryPoints>[number], context: DialogContext) {
	const link = entry.dialog.links[entry.linkId]!;
	if (entry.ownCond && !checkDialogCondition(entry.dialog.cond, context)) return false;
	return entry.dialog.phases[entry.phaseId]!.next.includes(entry.linkId) && checkDialogCondition(link.cond, context);
}

/** Sigue la conversación desde la opción hasta el final y devuelve las competencias que da. */
function grantedSkills(dialog: RuntimeDialog, linkId: string, context: DialogContext) {
	const granted: number[] = [];
	let link = dialog.links[linkId]!;
	for (let step = 0; step < 30; step++) {
		const phase = dialog.phases[link.target]!;
		for (const effect of phase.effects) if (effect.type === 'skill') granted.push(effect.skillid);
		const next = phase.next
			.map(id => dialog.links[id]!)
			.filter(candidate => checkDialogCondition(candidate.cond, context));
		if (next.length === 0) return granted;
		expect(next).toHaveLength(1);
		link = next[0]!;
	}
	throw new Error(`La conversación ${dialog.id} no termina`);
}

describe('1. cada raza recibe Invocador de su NPC', () => {
	it('las opciones que conceden Invocador conservan la elegibilidad de cada diálogo inyectado', () => {
		for (const source of invocationDialogs) {
			if (!source.inject?.length || source.id === 'invoc_zenit') continue;
			for (const injection of source.inject) {
				const host = runtimeDialogs.get(injection.dialogId)!;
				const grants = Object.values(host.links).filter(
					link =>
						link.id.startsWith(`${source.id}_`) &&
						host.phases[link.target]!.effects.some(effect => effect.type === 'skill' && effect.skillid === INVOCATEUR)
				);
				expect(grants).not.toHaveLength(0);
				for (const link of grants) {
					const eligible = cases(withNpc)
						.map(([, , raceId]) => createContext(raceId))
						.find(context => checkDialogCondition(source.cond, context))!;
					expect(checkDialogCondition(link.cond, eligible)).toBe(true);
					expect(checkDialogCondition(link.cond, createContext(RaceEnum.QUETZU))).toBe(false);
					expect(checkDialogCondition(link.cond, createContext(eligible.dinoz.raceId, { awakened: false }))).toBe(
						false
					);
					eligible.world.activeFeatures.clear();
					expect(checkDialogCondition(link.cond, eligible)).toBe(false);
				}
			}
		}
	});

	it.each(cases(withNpc))('%s', (_name, _skill, raceId) => {
		const entries = entryPoints(raceId);
		expect(entries.length).toBeGreaterThan(0);
		const otherRace = raceId === RaceEnum.WINKS || raceId === RaceEnum.WINKS_DEMON ? RaceEnum.ROCKY : RaceEnum.WINKS;
		for (const entry of entries) {
			const context = createContext(raceId);
			expect(isOffered(entry, context)).toBe(true);
			expect(grantedSkills(entry.dialog, entry.linkId, context)).toEqual([INVOCATEUR]);
			// No se ofrece sin el despertar, a otra raza, ni a un Dino que ya tiene Invocador.
			expect(isOffered(entry, createContext(raceId, { awakened: false }))).toBe(false);
			expect(isOffered(entry, createContext(otherRace))).toBe(false);
			expect(isOffered(entry, createContext(raceId, { skillIds: [INVOCATEUR] }))).toBe(false);
		}
	});

	it('el Quetzu no tiene NPC: Quetzalcoatl no pide Invocador', () => {
		expect(entryPoints(RaceEnum.QUETZU)).toEqual([]);
		expect(skillList[Skill.QUETZACOATL].unlockedFrom).toEqual([Skill.FOUDRE]);
	});
});

describe('2. con Invocador y sus competencias, la invocación se desbloquea y se aprende', () => {
	it.each(cases(withNpc))('%s', async (_name, skill, raceId) => {
		const prerequisites = skill.unlockedFrom!.filter(id => id !== INVOCATEUR);
		expect(prerequisites.length).toBeGreaterThanOrEqual(2);
		const createMany = vi.fn();
		const db = (skills: number[]) =>
			({
				dinoz: {
					findUnique: vi.fn().mockResolvedValue({
						raceId,
						skills: skills.map(skillId => ({ skillId })),
						unlockableSkills: []
					})
				},
				dinozSkillsUnlockable: { createMany }
			}) as never;
		// Sin las otras competencias, Invocador solo no desbloquea nada.
		await expect(unlockSkillsFrom(1, INVOCATEUR, db([INVOCATEUR]))).resolves.toEqual([]);
		// Con todas, al recibir Invocador la invocación queda desbloqueada...
		const owned = [...prerequisites, INVOCATEUR];
		await expect(unlockSkillsFrom(1, INVOCATEUR, db(owned))).resolves.toEqual([skill.id]);
		// ...y, una vez desbloqueada, se puede aprender al subir de nivel en cualquiera de sus elementos.
		const dinoz = { raceId, status: [], skills: owned.map(skillId => ({ skillId })), unlockableSkills: [] };
		for (const element of new Set(skill.element)) {
			expect(getLearnableSkills(dinoz, element).map(learnable => learnable.skillId)).toContain(skill.id);
		}
		// Sin Invocador no se puede aprender.
		const withoutInvocateur = { ...dinoz, skills: prerequisites.map(skillId => ({ skillId })) };
		expect(getLearnableSkills(withoutInvocateur).map(learnable => learnable.skillId)).not.toContain(skill.id);
	});
});

describe('3. la invocación se ejecuta en combate, una vez por combate', () => {
	const createFight = (skill: SkillDetails): DetailedFight => {
		const memory = { existingMonsters: 0, renfortApplied: 0, wormCalls: 0 };
		const fiche = monsterList[Monster.GOUPIGNON];
		const monster = (team: 0 | 1) => initializeMonster(memory, null, team, fiche, PlaceEnum.ANYWHERE, false, () => 0.5);
		const invoker = monster(0);
		invoker.skills = [skill];
		invoker.invocations = 1;
		invoker.maxEnergy = 100;
		invoker.energy = 100;
		return {
			rng: mulberry32(7),
			place: PlaceEnum.ANYWHERE,
			outcome: null,
			steps: [],
			overtimeDamage: 0,
			initialDinozList: [],
			fighters: [invoker, monster(0), monster(1), monster(1)],
			protectedFighters: [],
			deads: [],
			time: 0,
			nextStatusTrigger: 0,
			nextCycleTrigger: 0,
			lastFighterId: undefined,
			attackerData: { hasCook: false },
			defenderData: { hasCook: false },
			rules: { ...MONSTER_FIGHT_RULES },
			stats: {} as DetailedFight['stats'],
			cursedWandTargets: []
		};
	};

	it.each(invocations.map(skill => [skill.name, skill] as const))('%s', (_name, skill) => {
		expect(skill.activatable).toBe(true);
		expect(skill.probability).toBeGreaterThan(0);
		expect(skill.anim).toBeTruthy();
		const fight = createFight(skill);
		const invoker = fight.fighters[0]!;
		// Con la tirada a favor, el combate elige la invocación.
		fight.rng = () => 0;
		expect(randomlyGetSkill(fight, invoker)?.id).toBe(skill.id);
		fight.rng = mulberry32(7);
		expect(() => activateSkill(fight, skill)).not.toThrow();
		expect(fight.steps.some(step => step.action === 'skillAnnounce' && step.skill === skill.id)).toBe(true);
		// The fight draws the invocation only from a step with targets: without one, it was announced and
		// nothing appeared (the Nuagoz's Fujin and the other invocations that neither attack nor heal).
		const shown = fight.steps.find(step => step.action === 'skillActivate' && step.skill === skill.id);
		expect(shown && 'targets' in shown ? shown.targets.length : 0).toBeGreaterThan(0);
		expect(invoker.invocations).toBe(0);
		// Ya usada: no se vuelve a elegir en este combate.
		invoker.energy = 100;
		fight.rng = () => 0;
		expect(randomlyGetSkill(fight, invoker)).toBeNull();
	});

	it('un Dino con las invocaciones bloqueadas (Desterrado de los Dioses) no invoca', () => {
		const skill = skillList[Skill.GOLEM];
		const fight = createFight(skill);
		addStatus(fight, fight.fighters[0]!, FightStatus.NO_INVOCATION);
		fight.rng = () => 0;
		expect(randomlyGetSkill(fight, fight.fighters[0]!)).toBeNull();
	});
});
