import { ElementType } from '@dinorpg/core/models/enums/ElementType.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { Monster, monsterList } from '@dinorpg/core/models/monster/monsterList.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import { TIME_BASE, TIME_FACTOR } from '@dinorpg/core/utils/fightConstants.js';
import { describe, expect, it } from 'vitest';

import { MONSTER_FIGHT_RULES } from '../../src/utils/fight/fight.mapper.js';
import { playFighterTurn } from '../../src/utils/fight/fightMethods.js';
import type { DetailedFight } from '../../src/utils/fight/generateFight.js';
import { cloneDinoz, initializeDinoz, initializeMonster } from '../../src/utils/fight/getFighters.js';

const place = PlaceEnum.DINOVILLE;
const rng = () => 0.55;
const baseDelay = TIME_BASE * TIME_FACTOR;

function dino(id: number, skills: Skill[]) {
	const data = {
		id,
		userId: 'test' + id,
		display: 'st00000000000000',
		name: 'Dino ' + id,
		level: 30,
		life: 250,
		maxLife: 250,
		nbrUpFire: 5,
		nbrUpWood: 4,
		nbrUpWater: 3,
		nbrUpLightning: 2,
		nbrUpAir: 15,
		skills: skills.map(skillId => ({ skillId })),
		items: [],
		status: [],
		catches: []
	};
	return initializeDinoz(null, id - 1, data, place, false, rng);
}

function fight(skills: Skill[]): DetailedFight {
	const attacker = dino(1, skills);
	return {
		rng,
		place,
		outcome: null,
		steps: [],
		overtimeDamage: 0,
		initialDinozList: [],
		fighters: [attacker, dino(2, [])],
		protectedFighters: [],
		deads: [],
		time: attacker.time,
		nextStatusTrigger: 5000,
		nextCycleTrigger: 5000,
		lastFighterId: undefined,
		attackerData: { hasCook: false },
		defenderData: { hasCook: false },
		rules: { ...MONSTER_FIGHT_RULES },
		stats: {} as DetailedFight['stats'],
		cursedWandTargets: []
	};
}

function delayAfterTurn(battle: DetailedFight) {
	const attacker = battle.fighters[0];
	const before = attacker.time;
	playFighterTurn(battle);
	expect(battle.steps.some(step => step.action === 'hit')).toBe(true);
	return attacker.time - before;
}

describe('Air turn delay', () => {
	it.each([
		{ skills: [], factor: 1 },
		{ skills: [Skill.EVEIL], factor: 0.8 },
		{ skills: [Skill.TAICHI], factor: 1.2 },
		{ skills: [Skill.MEDITATION_TRANSCENDANTALE], factor: 1.25 },
		{ skills: [Skill.TAICHI, Skill.EVEIL], factor: 0.96 },
		{ skills: [Skill.TAICHI, Skill.EVEIL, Skill.MEDITATION_TRANSCENDANTALE], factor: 1.2 }
	])('applies the multiplier $factor once after an Air turn with $skills', ({ skills, factor }) => {
		const battle = fight(skills);
		const attacker = battle.fighters[0];
		expect(attacker.element).toBe(ElementType.AIR);
		expect(attacker.time).toBe(dino(1, []).time);
		expect(delayAfterTurn(battle)).toBe(Math.round(baseDelay * factor));
		expect(attacker.element).toBe(ElementType.FIRE);
	});

	it.each([ElementType.FIRE, ElementType.WOOD, ElementType.WATER, ElementType.LIGHTNING])(
		'keeps the usual delay for element %i',
		element => {
			const battle = fight([Skill.TAICHI, Skill.EVEIL, Skill.MEDITATION_TRANSCENDANTALE]);
			battle.fighters[0].element = element;
			expect(delayAfterTurn(battle)).toBe(baseDelay);
		}
	);

	it('combines the Air multiplier with the global delay and preserves it on clones', () => {
		const battle = fight([Skill.EVEIL]);
		const attacker = battle.fighters[0];
		attacker.stats.speed.global = 1.5;
		expect(cloneDinoz(attacker, battle).stats.speed[ElementType.AIR]).toBeCloseTo(0.8);
		expect(delayAfterTurn(battle)).toBe(Math.round(baseDelay * 1.5 * 0.8));
	});

	it('uses the same Air delay when a monster has an Air passive', () => {
		const monster = { ...monsterList[Monster.FRUTOX_DEFENDER], skills: [Skill.TAICHI] };
		const enemy = initializeMonster(
			{ existingMonsters: 0, renfortApplied: 0, wormCalls: 0 },
			null,
			1,
			monster,
			place,
			false,
			rng
		);
		expect(enemy.stats.speed[ElementType.AIR]).toBeCloseTo(1.2);
	});
});
