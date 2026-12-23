import { GameEvent } from '@dinorpg/core/models/game/gameEvents.js';
import type { MonsterFiche } from '@dinorpg/core/models/monster/monsterFiche.js';
import { Monster, monsterList } from '@dinorpg/core/models/monster/monsterList.js';
import { describe, expect, it } from 'vitest';

import { boostChristmasEncounter } from '../../src/Events/Service/christmasEncounter.service.js';
import { drawMonsterGroup } from '../../src/utils/fight/monsterGroup.js';

const names = (monsters: readonly MonsterFiche[]) => monsters.map(({ name }) => name).join(' ');
const draws = [0, 0.3, 0.6, 0.99];

/** Every group that comes with that much level left. */
const groupsOf = (monster: MonsterFiche, levelLeft: number) =>
	[...new Set(draws.map(draw => names(drawMonsterGroup(monster, levelLeft, () => draw))))].sort();

describe('grupos de monstruos', () => {
	it.each([1, 12, 70, 400])('los Wistitis salen siempre de a tres o cuatro, con %i de nivel disponible', level => {
		expect(groupsOf(monsterList[Monster.WISTITI], level)).toEqual([
			'wistiti wistiti wistiti',
			'wistiti wistiti wistiti wistiti'
		]);
	});

	it.each([1, 12, 70, 400])('el Cocodrino trae uno o dos mosquitos, con %i de nivel disponible', level => {
		expect(groupsOf(monsterList[Monster.COCODRINO], level)).toEqual([
			'cocodrino mosquito',
			'cocodrino mosquito mosquito'
		]);
	});

	it('los demás grupos siguen recortándose cuando ya no queda nivel', () => {
		const wolf = { ...monsterList[Monster.MOSQUITO], name: 'lobo', level: 10, groups: [{ quantity: 3, odds: 1 }] };
		expect(drawMonsterGroup(wolf, 100)).toHaveLength(4);
		expect(drawMonsterGroup(wolf, 25)).toHaveLength(3);
		expect(drawMonsterGroup(wolf, 5)).toHaveLength(1);
	});

	it('quien viene solo no gasta azar', () => {
		const rng = () => expect.unreachable('no debe tirar') as never;
		expect(names(drawMonsterGroup(monsterList[Monster.MOSQUITO], 70, rng))).toBe('mosquito');
	});

	it('en Navidad tampoco se rompen los grupos de la isla', () => {
		const piglou = { ...monsterList[Monster.MOSQUITO], name: 'piglou', level: 20, events: [GameEvent.CHRISTMAS] };
		const entries = [Monster.WISTITI, Monster.COCODRINO]
			.map(id => ({ monster: monsterList[id], odds: 100 }))
			.concat({ monster: piglou, odds: 30 });
		let seed = 7;
		const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
		let boosted = 0;
		for (let i = 0; i < 400; i++) {
			const original = [monsterList[Monster.WISTITI]];
			const result = boostChristmasEncounter(entries, 700, 20, original, () => original, rng);
			if (result === original) continue;
			boosted++;
			expect(names(result).replaceAll(/(wistiti ?){3,}|cocodrino mosquito ?|mosquito ?|piglou ?/gu, '')).toBe('');
		}
		expect(boosted).toBeGreaterThan(0);
	});
});
