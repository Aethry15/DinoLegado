import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { FightStatus } from '@dinorpg/core/models/fight/fightStatus.js';
import { Item } from '@dinorpg/core/models/items/itemList.js';
import { describe, expect, it } from 'vitest';

import { calculateFightBetweenPlayers } from '../../src/Fight/Service/fight.service.js';
import { CLAN_BATTLE_RULES, type DinozToGetFighter } from '../../src/utils/fight/fight.mapper.js';

const dino = (id: number, ...items: Item[]): DinozToGetFighter => ({
	id,
	userId: `player-${id}`,
	name: `Dino ${id}`,
	level: 20,
	life: 200,
	maxLife: 200,
	nbrUpFire: 4,
	nbrUpWood: 4,
	nbrUpWater: 4,
	nbrUpLightning: 4,
	nbrUpAir: 4,
	display: 'st00000000000000',
	items: items.map(itemId => ({ itemId })),
	skills: [],
	status: [],
	catches: []
});

function battle(...opponentItems: Item[]) {
	return calculateFightBetweenPlayers(
		CLAN_BATTLE_RULES,
		[dino(1, ...opponentItems)],
		false,
		[dino(2, Item.STRONG_TEA), dino(3, Item.STRONG_TEA)],
		false,
		PlaceEnum.DINOVILLE,
		undefined,
		'strong-tea'
	);
}

describe('Strong Tea in clan battles', () => {
	it('leaves both teas unused when nobody has the beer status', () => {
		const result = battle();
		expect(result.defenders.flatMap(f => f.itemsUsed)).not.toContain(Item.STRONG_TEA);
		expect(result.steps.some(s => s.action === 'itemUse' && s.itemId === Item.STRONG_TEA)).toBe(false);
	});

	it('uses one tea to clear beer from its own team and keeps the second tea', () => {
		const result = battle(Item.BEER);
		expect(result.defenders.flatMap(f => f.itemsUsed)).toEqual([Item.STRONG_TEA]);
		const cured = result.steps.flatMap(s =>
			s.action === 'removeStatus' && s.status === FightStatus.BEER ? [s.fighter.id] : []
		);
		expect(cured.sort()).toEqual([2, 3]);
	});
});
