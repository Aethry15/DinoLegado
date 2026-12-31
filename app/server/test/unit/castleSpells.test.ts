import type { ClanSpell } from '@dinorpg/core/models/clan/clanSpells.js';
import { ElementType } from '@dinorpg/core/models/enums/ElementType.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { FighterType } from '@dinorpg/core/models/fight/fighterType.js';
import { FightOutcome } from '@dinorpg/core/models/fight/fightResult.js';
import type { FightStep } from '@dinorpg/core/models/fight/fightStep.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { Monster, monsterList } from '@dinorpg/core/models/monster/monsterList.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import { expect, it } from 'vitest';

import { calculateFightBetweenPlayers } from '../../src/Fight/Service/fight.service.js';
import { CLAN_WAR_RULES, type DinozToGetFighter } from '../../src/utils/fight/fight.mapper.js';

const dinoz = (id: number, more: Partial<DinozToGetFighter> = {}): DinozToGetFighter => ({
	id,
	userId: 'test',
	display: 'st00000000000000',
	name: `Dinoz ${id}`,
	level: 30,
	life: 100,
	maxLife: 100,
	nbrUpFire: 10,
	nbrUpWood: 10,
	nbrUpWater: 10,
	nbrUpLightning: 10,
	nbrUpAir: 10,
	items: [],
	skills: [],
	status: [],
	catches: [],
	...more
});
const SEEDS = Array.from({ length: 30 }, (_, index) => `seed ${index}`);
const RAIDERS = [dinoz(1), dinoz(2)];
const GUARDS = [dinoz(11), dinoz(12)];
const fight = (spells: ClanSpell[], seed: string, raiders = RAIDERS, guards = GUARDS, cage = false) =>
	calculateFightBetweenPlayers(CLAN_WAR_RULES, raiders, false, guards, false, PlaceEnum.DINOVILLE, undefined, seed, {
		spells,
		monsters: cage ? [monsterList[Monster.GOUPIGNON]] : []
	});
const announced = (steps: FightStep[]) => steps.flatMap(step => (step.action === 'fightText' ? [step.text.text] : []));
const gone = (steps: FightStep[]) => steps.flatMap(step => (step.action === 'leave' ? [step.fighter.id] : []));
const beforeTheFirstTurn = (steps: FightStep[]) =>
	steps.slice(
		0,
		steps.findIndex(step => step.action === 'newTurn')
	);

it('without spells says nothing and uses none', () => {
	const { steps, spentSpells } = fight([], 'one');
	expect(announced(steps)).toEqual([]);
	expect(spentSpells).toBeUndefined();
});

it.each([
	['drought', ElementType.WATER],
	['overload', ElementType.LIGHTNING]
] as const)('%s leaves every fighter without its element', (spell, element) => {
	const only = { nbrUpFire: 0, nbrUpWood: 0, nbrUpWater: 0, nbrUpLightning: 0, nbrUpAir: 0 };
	const strong = element === ElementType.WATER ? { ...only, nbrUpWater: 60 } : { ...only, nbrUpLightning: 60 };
	const damage = (spells: ClanSpell[]) => {
		let total = 0;
		for (const seed of SEEDS) {
			const { steps, spentSpells } = fight(spells, seed, [dinoz(1, strong)], [dinoz(11, strong)]);
			expect(spentSpells ?? []).toEqual(spells);
			if (spells.length) expect(announced(beforeTheFirstTurn(steps))).toEqual([`clanWar.spells.${spell}.name`]);
			const hits = steps.flatMap(step =>
				step.action === 'hit' && step.elements.includes(element) ? [step.damage ?? 0] : []
			);
			expect(hits.length).toBeGreaterThan(0);
			total += Math.max(...hits);
		}
		return total / SEEDS.length;
	};
	expect(damage([spell])).toBeLessThan(damage([]) / 2);
});

it('terror sends one attacker away unharmed, but never the only one', () => {
	const cowards = new Set<number>();
	for (const seed of SEEDS) {
		const { steps, spentSpells, attackers } = fight(['terror'], seed);
		const [coward] = gone(beforeTheFirstTurn(steps));
		cowards.add(coward);
		expect(spentSpells).toEqual(['terror']);
		expect(attackers.find(({ dinozId }) => dinozId === coward)?.hpLost).toBe(0);

		const alone = fight(['terror'], seed, [dinoz(1)]);
		expect(alone.spentSpells).toBeUndefined();
		expect(gone(alone.steps)).toEqual([]);
	}
	expect([...cowards].sort()).toEqual([1, 2]);
});

it('abomination puts the Venerable in the place of guards and caged monster', () => {
	for (const seed of SEEDS) {
		const { steps, spentSpells, defenders, fighters, outcome } = fight(['abomination'], seed, RAIDERS, GUARDS, true);
		expect(spentSpells).toEqual(['abomination']);
		expect(gone(beforeTheFirstTurn(steps)).sort((a, b) => a - b)).toEqual([-1, 11, 12]);
		expect(defenders.map(({ hpLost }) => hpLost)).toEqual([0, 0]);
		const venerable = fighters.find(({ name }) => name === 'vener2');
		expect(venerable).toMatchObject({ id: -2, type: FighterType.BOSS, attacker: false, startingHp: 1000 });
		expect(steps).toContainEqual({ action: 'arrive', fid: -2 });
		expect(outcome).not.toBe(FightOutcome.AttackerWin);
	}
});

it('abomination defends a castle that has nobody else', () => {
	const { fighters, outcome, spentSpells } = fight(['abomination'], 'one', RAIDERS, []);
	expect(fighters.filter(({ attacker }) => !attacker).map(({ name }) => name)).toEqual(['vener2']);
	expect(outcome).not.toBe(FightOutcome.AttackerWin);
	expect(spentSpells).toEqual(['abomination']);
});

it('drought and overload are kept when nobody defends; terror is not', () => {
	const { spentSpells, outcome, steps } = fight(['drought', 'overload', 'terror', 'mirror'], 'one', RAIDERS, []);
	expect(outcome).toBe(FightOutcome.AttackerWin);
	expect(spentSpells).toEqual(['terror']);
	expect(gone(steps)).toHaveLength(1);
});

const HYPNOTIST = { skills: [{ skillId: Skill.HYPNOSE }], life: 100 };
const turned = (steps: FightStep[]) =>
	steps.flatMap(step =>
		step.action === 'skillActivate' && step.skill === Skill.HYPNOSE ? step.targets.map(({ tid }) => tid) : []
	);

it('mirror turns the attacker that hypnotizes, once and until the end', () => {
	let seen = 0;
	for (const seed of SEEDS) {
		const { steps, spentSpells, attackers, defenders } = fight(['mirror'], seed, [dinoz(1, HYPNOTIST), dinoz(2)]);
		const targets = turned(steps);
		if (!targets.length) {
			expect(spentSpells).toBeUndefined();
			continue;
		}
		seen++;
		expect(targets).toEqual([1]);
		expect(spentSpells).toEqual(['mirror']);
		expect(announced(steps)).toEqual(['clanWar.spells.mirror.name']);
		expect(steps.some(step => step.action === 'endHypnosis')).toBe(false);
		// It is still one of the attackers for the results.
		expect(attackers.map(({ dinozId }) => dinozId).sort()).toEqual([1, 2]);
		expect(defenders).toHaveLength(2);
	}
	expect(seen).toBeGreaterThan(5);
});

it('mirror ends the fight when the one that hypnotizes was alone', () => {
	let seen = 0;
	for (const seed of SEEDS) {
		const { spentSpells, outcome } = fight(['mirror'], seed, [dinoz(1, HYPNOTIST)]);
		if (!spentSpells) continue;
		seen++;
		expect(outcome).toBe(FightOutcome.DefenderWin);
	}
	expect(seen).toBeGreaterThan(3);
});

it('mirror waits behind a mask, and lets the guards hypnotize', () => {
	const mask = dinoz(12, { items: [{ itemId: itemList[Item.CUZCUSSIAN_MASK].itemId }] });
	let hypnotized = 0;
	for (const seed of SEEDS) {
		const masked = fight(['mirror'], seed, [dinoz(1, HYPNOTIST), dinoz(2)], [dinoz(11), mask]);
		const uses = masked.steps.some(step => step.action === 'itemUse' && step.itemId === Item.CUZCUSSIAN_MASK);
		if (uses) expect(turned(masked.steps)).toEqual([]);

		const guards = fight(['mirror'], seed, RAIDERS, [dinoz(11, HYPNOTIST), dinoz(12)]);
		expect(guards.spentSpells).toBeUndefined();
		hypnotized += turned(guards.steps).filter(id => id < 10).length;
	}
	expect(hypnotized).toBeGreaterThan(3);
});

it('all the spells at once leave a fight that can be told', () => {
	for (const seed of SEEDS) {
		const { attackers, defenders } = fight(
			['mirror', 'terror', 'overload', 'drought', 'abomination'],
			seed,
			[dinoz(1, HYPNOTIST), dinoz(2), dinoz(3)],
			GUARDS,
			true
		);
		for (const { hpLost } of [...attackers, ...defenders]) {
			expect(hpLost).toBeGreaterThanOrEqual(0);
			expect(hpLost).toBeLessThanOrEqual(100);
		}
	}
});
