import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { FightStatus } from '@dinorpg/core/models/fight/fightStatus.js';
import { LifeEffect } from '@dinorpg/core/models/fight/transpiler.js';
import { Item } from '@dinorpg/core/models/items/itemList.js';
import { Monster, monsterList } from '@dinorpg/core/models/monster/monsterList.js';
import { describe, expect, it } from 'vitest';

import { calculateFightVsMonsters } from '../../src/utils/fight/calculateFightVsMonsters.js';
import type { DinozToGetFighter } from '../../src/utils/fight/fight.mapper.js';

const dinoz = (items: Item[] = []): DinozToGetFighter => ({
	id: 1,
	userId: 'user',
	name: 'Dino',
	level: 70,
	life: 400,
	maxLife: 400,
	nbrUpFire: 14,
	nbrUpWood: 14,
	nbrUpWater: 14,
	nbrUpLightning: 14,
	nbrUpAir: 14,
	placeId: PlaceEnum.JMARAI,
	raceId: 1,
	display: 'synthetic',
	mission: [],
	skills: [],
	status: [],
	items: items.map(itemId => ({ itemId })),
	catches: []
});

/** What the mosquito does in many fights, always the same ones. */
function fights(items: Item[] = [], count = 120) {
	const total = {
		chances: 0,
		poisoned: 0,
		announced: 0,
		antidotes: 0,
		blows: 0,
		dodged: 0,
		poisonDamage: new Set<number>()
	};
	for (let seed = 1; seed <= count; seed++) {
		const { steps } = calculateFightVsMonsters(
			[dinoz(items)],
			{ id: 'user', cooker: false, clanId: null },
			PlaceEnum.JMARAI,
			[monsterList[Monster.MOSQUITO]],
			String(seed)
		);
		let poisoned = false;
		let stung = false;
		for (const step of steps) {
			if (step.action === 'hit') {
				if (step.fighter.id === 1) {
					total.blows++;
					if (step.damage === null) total.dodged++;
				} else {
					stung = !!step.damage;
					if (stung && !poisoned) total.chances++;
				}
			} else if (step.action === 'skillAnnounce' || step.action === 'skillActivate') {
				total.announced++;
			} else if (step.action === 'itemUse' && step.itemId === Item.ANTIDOTE) {
				total.antidotes++;
			} else if (step.action === 'addStatus' && step.status === FightStatus.POISONED && step.fighter.id === 1) {
				expect(stung, 'solo envenena si la picadura entra').toBe(true);
				poisoned = true;
				total.poisoned++;
			} else if (step.action === 'removeStatus' && step.status === FightStatus.POISONED && step.fighter.id === 1) {
				poisoned = false;
			} else if (step.action === 'looseHp' && step.fid === 1 && step.fx === LifeEffect.Poison) {
				total.poisonDamage.add(step.hp);
			}
		}
	}
	return total;
}

describe('el mosquito de la Isla de Jazz en combate', () => {
	it('envenena una de cada cinco picaduras y esquiva uno de cada cinco golpes', () => {
		const { chances, poisoned, blows, dodged, poisonDamage } = fights();
		expect(poisoned / chances).toBeGreaterThan(0.16);
		expect(poisoned / chances).toBeLessThan(0.24);
		expect(dodged / blows).toBeGreaterThan(0.16);
		expect(dodged / blows).toBeLessThan(0.24);
		expect(Math.max(...poisonDamage)).toBe(8);
	});

	it('envenena sin mostrar el nombre de ningún poder', () => {
		const { announced, poisoned } = fights([], 30);
		expect(poisoned).toBeGreaterThan(0);
		expect(announced).toBe(0);
	});

	it('no puede con quien lleva un antiveneno', () => {
		const { antidotes, poisoned } = fights([Item.ANTIDOTE], 30);
		expect(antidotes).toBeGreaterThan(0);
		expect(poisoned).toBe(0);
	});
});
