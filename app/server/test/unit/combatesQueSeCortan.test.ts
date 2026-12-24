/** Combates que terminaban con «Ha ocurrido un error» en lugar de un resultado. */
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { FightOutcome } from '@dinorpg/core/models/fight/fightResult.js';
import { FightStatus } from '@dinorpg/core/models/fight/fightStatus.js';
import { Boss, bossList } from '@dinorpg/core/models/monster/bossList.js';
import { Monster, monsterList } from '@dinorpg/core/models/monster/monsterList.js';
import { Skill, skillList } from '@dinorpg/core/models/skills/skillList.js';
import { describe, expect, it, vi } from 'vitest';

import { MONSTER_FIGHT_RULES } from '../../src/utils/fight/fight.mapper.js';
import {
	activateEvent,
	activateSkill,
	addStatus,
	getRandomOpponentForAssault,
	playFighterTurn
} from '../../src/utils/fight/fightMethods.js';
import type { DetailedFight } from '../../src/utils/fight/generateFight.js';
import { type DetailedFighter, initializeMonster } from '../../src/utils/fight/getFighters.js';
import { mulberry32 } from '../../src/utils/prng.js';

vi.mock('../../src/prisma.js', () => ({ prisma: {} }));

function createFight(seed = 7) {
	const memory = { existingMonsters: 0, renfortApplied: 0, wormCalls: 0 };
	const monster = (team: 0 | 1) => {
		const fighter = initializeMonster(
			memory,
			null,
			team,
			monsterList[Monster.GOUPIGNON],
			PlaceEnum.ANYWHERE,
			false,
			() => 0.5
		);
		fighter.skills = [];
		fighter.maxEnergy = 100;
		fighter.energy = 100;
		return fighter;
	};
	const fighter = monster(0);
	const ally = monster(0);
	const rivals = [monster(1), monster(1)];
	const fight = {
		rng: mulberry32(seed),
		place: PlaceEnum.ANYWHERE,
		outcome: null,
		steps: [],
		overtimeDamage: 0,
		initialDinozList: [],
		fighters: [fighter, ally, ...rivals],
		protectedFighters: [],
		deads: [],
		time: 0,
		nextStatusTrigger: Infinity,
		nextCycleTrigger: 0,
		lastFighterId: undefined,
		attackerData: { hasCook: false },
		defenderData: { hasCook: false },
		rules: { ...MONSTER_FIGHT_RULES },
		stats: { attack: {}, defense: {} },
		cursedWandTargets: []
	} as unknown as DetailedFight;
	return { fight, fighter, rivals };
}
const announced = (fight: DetailedFight) =>
	fight.steps.flatMap(step => (step.action === 'skillAnnounce' ? [step.skill] : []));

describe('Roca', () => {
	it('un rival con Roca fuera de alcance no deja al atacante sin objetivo', () => {
		for (let seed = 0; seed < 30; seed++) {
			const { fight, fighter, rivals } = createFight(seed);
			rivals[0].hasRock = true;
			addStatus(fight, rivals[0], FightStatus.FLYING);
			expect(getRandomOpponentForAssault(fight, fighter)).toBe(rivals[1]);
		}
	});
});

describe('Grito de guerra', () => {
	const shout = (skills: Skill[], prepare?: (fight: DetailedFight, fighter: DetailedFighter) => void) => {
		const { fight, fighter } = createFight();
		fighter.skills = skills.map(id => ({ ...skillList[id] }));
		prepare?.(fight, fighter);
		activateSkill(fight, skillList[Skill.CRI_DE_GUERRE]);
		return fighter.nextSkill?.id;
	};

	it('prepara una habilidad activa, nunca un evento', () => {
		expect(shout([Skill.BRASERO, Skill.PAUME_CHALUMEAU])).toBe(Skill.PAUME_CHALUMEAU);
		expect(shout([Skill.BRASERO])).toBeUndefined();
	});

	it('no prepara una que ya no se puede usar', () => {
		const used = (_: DetailedFight, fighter: DetailedFighter) => void (fighter.hasUsedHyperventilation = true);
		expect(shout([Skill.HYPERVENTILATION])).toBe(Skill.HYPERVENTILATION);
		expect(shout([Skill.HYPERVENTILATION], used)).toBeUndefined();
	});

	it('si deja de poder usarse antes de su turno, el dinoz juega normal', () => {
		const { fight, fighter } = createFight();
		fighter.nextSkill = { ...skillList[Skill.OURANOS] };
		fight.environment = { type: Skill.ABYSSE, caster: fight.fighters[2], turnsLeft: 5, timeout: 1e6 } as never;
		expect(() => playFighterTurn(fight)).not.toThrow();
		expect(fighter.nextSkill).toBeUndefined();
		expect(announced(fight)).not.toContain(Skill.OURANOS);
	});
});

describe('Sin rivales', () => {
	it('si el último rival cae antes del turno, el combate termina con victoria', () => {
		const { fight, fighter, rivals } = createFight();
		fighter.nextSkill = { ...skillList[Skill.DISQUE_VACUUM] };
		fight.environment = { type: Skill.FEU_DE_ST_ELME, caster: fighter, turnsLeft: 5, timeout: 1e6 } as never;
		for (const rival of rivals) {
			rival.hp = 1;
			addStatus(fight, rival, FightStatus.LIGHTNING_STRUCK);
		}
		expect(() => playFighterTurn(fight)).not.toThrow();
		expect(fight.outcome).toBe(FightOutcome.AttackerWin);
		expect(announced(fight)).toEqual([]);
	});
});

describe('Clon acuoso', () => {
	it('no hace nada en un jefe', () => {
		const { fight } = createFight();
		expect(bossList[Boss.MASTER_CHA].skills).toContain(Skill.CLONE_AQUEUX);
		expect(activateEvent(fight, skillList[Skill.CLONE_AQUEUX])).toBe(false);
		expect(fight.fighters).toHaveLength(4);
		expect(fight.steps).toEqual([]);
	});
});
