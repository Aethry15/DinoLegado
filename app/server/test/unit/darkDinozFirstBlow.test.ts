/**
 * The first blow of the Dark Dinoz hurts any Dinoz, however good its defense. The ones after it are normal.
 */
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { FightStatus } from '@dinorpg/core/models/fight/fightStatus.js';
import type { HitStep } from '@dinorpg/core/models/fight/fightStep.js';
import { Item } from '@dinorpg/core/models/items/itemList.js';
import { monsterByKey } from '@dinorpg/core/models/monster/monsterKeyMap.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import { describe, expect, it } from 'vitest';

import { calculateFightVsMonsters } from '../../src/utils/fight/calculateFightVsMonsters.js';

type Team = Parameters<typeof calculateFightVsMonsters>[0];
type User = Parameters<typeof calculateFightVsMonsters>[1];

const DARK = ['darkic', 'darkid', 'darkie', 'darkif', 'darkig', 'darkih'] as const;
const LIFE = 1000;
const FIRST_BLOW = { min: 90, max: 150 };
/** What a normal hit takes at most from a Dinoz with this defense. */
const NORMAL_HIT = 20;
/** With this defense, every normal hit stays at the minimum of 1. */
const armoured = {
	id: 1,
	userId: 'player',
	name: 'Tank',
	display: '0BBBBBBBBBBB0000',
	level: 60,
	life: LIFE,
	maxLife: LIFE,
	nbrUpFire: 1000,
	nbrUpWood: 1000,
	nbrUpWater: 1000,
	nbrUpLightning: 1000,
	nbrUpAir: 1000,
	clanEggRank: null,
	items: [],
	skills: [],
	status: [],
	catches: []
} as unknown as Team[number];

/** The steps of a fight against these monsters. */
function fightSteps(
	keys: Array<(typeof DARK)[number] | 'goupi'>,
	seed: number,
	skillIds: Skill[] = [],
	life = LIFE,
	items: Item[] = []
) {
	// So much life that it is still there after many turns.
	const monsters = keys.map(key => ({ ...monsterByKey[key]!, hp: 1_000_000 }));
	const dinoz = {
		...armoured,
		life,
		maxLife: life,
		skills: skillIds.map(skillId => ({ skillId })),
		items: items.map(itemId => ({ itemId }))
	} as unknown as Team[number];
	return calculateFightVsMonsters(
		[dinoz],
		{ id: 'player', cooker: false } as unknown as User,
		PlaceEnum.FORCEBRUT,
		monsters,
		`first-blow-${keys.join('-')}-${seed}`
	).steps;
}

/** Assaults of the monster, in order. A dodged one has no damage. */
function assaults(
	key: (typeof DARK)[number] | 'goupi',
	seed: number,
	skillIds: Skill[] = [],
	life = LIFE,
	items: Item[] = []
) {
	return fightSteps([key], seed, skillIds, life, items)
		.filter((step): step is HitStep => step.action === 'hit' && step.target.id === armoured.id && !step.skill)
		.map(step => step.damage);
}

const seeds = Array.from({ length: 15 }, (_, i) => i);

describe('first blow of the Dark Dinoz', () => {
	it.each(DARK)('%s takes 90 to 150 points with the first assault that lands, and only with that one', key => {
		let landed = 0;
		for (const seed of seeds) {
			const [first, ...rest] = assaults(key, seed).filter(damage => damage !== null && damage > 0);
			if (first === undefined) continue;
			landed++;
			expect(first).toBeGreaterThanOrEqual(FIRST_BLOW.min);
			expect(first).toBeLessThanOrEqual(FIRST_BLOW.max);
			for (const damage of rest) expect(damage).toBeLessThan(NORMAL_HIT);
		}
		expect(landed).toBeGreaterThan(10);
	});

	it('never takes more than 80 % of the life, so a Dinoz with little of it stands the first blow', () => {
		const first = seeds.flatMap(seed => DARK.map(key => assaults(key, seed, [], 100).find(damage => damage)));
		expect(first.filter(damage => damage === 80).length).toBeGreaterThan(50);
		for (const damage of first) expect(damage ?? 0).toBeLessThanOrEqual(80);
	});

	it('is still to come after a dodge', () => {
		const dodgedFirst = seeds
			.flatMap(seed => DARK.map(key => assaults(key, seed, [Skill.REMANENCE_HERTZIENNE])))
			.filter(damages => damages[0] === null && damages.some(damage => damage));
		expect(dodgedFirst.length).toBeGreaterThan(0);
		for (const damages of dodgedFirst) {
			expect(damages.find(damage => damage)).toBeGreaterThanOrEqual(FIRST_BLOW.min);
		}
	});

	it.each(DARK)('%s never lands it once the Curse locker locks it, not even when it is free again', key => {
		let landed = 0;
		for (const seed of seeds) {
			for (const damage of assaults(key, seed, [], LIFE, [Item.CURSE_LOCKER])) {
				if (damage) landed++;
				expect(damage ?? 0).toBeLessThan(NORMAL_HIT);
			}
		}
		expect(landed).toBeGreaterThan(seeds.length);
	});

	it('the Curse locker takes it only from the Dark Dinoz it locks', () => {
		let free = 0;
		for (const seed of seeds) {
			const steps = fightSteps(['darkid', 'darkig'], seed, [], LIFE, [Item.CURSE_LOCKER]);
			const lock = steps.find(step => step.action === 'addStatus' && step.status === FightStatus.LOCKED);
			const lockedId = lock?.action === 'addStatus' ? lock.fighter.id : undefined;
			expect(lockedId).toBeLessThan(0);
			const strong = steps.filter(
				(step): step is HitStep => step.action === 'hit' && step.fighter.id < 0 && (step.damage ?? 0) >= FIRST_BLOW.min
			);
			for (const step of strong) expect(step.fighter.id).not.toBe(lockedId);
			expect(strong.length).toBeLessThanOrEqual(1);
			free += strong.length;
		}
		expect(free).toBeGreaterThan(10);
	});

	it('a Chromatic Diet does not take it: it leaves the element as it was', () => {
		for (const key of DARK) {
			for (const seed of seeds) {
				const first = assaults(key, seed, [Skill.DIETE_CHROMATIQUE]).find(damage => damage);
				if (first) expect(first).toBeGreaterThanOrEqual(FIRST_BLOW.min);
			}
		}
	});

	it('changes nothing for the other monsters', () => {
		for (const seed of seeds) {
			for (const damage of assaults('goupi', seed)) expect(damage ?? 0).toBeLessThan(NORMAL_HIT);
		}
	});
});
