import type { MonsterFiche } from '@dinorpg/core/models/monster/monsterFiche.js';
import { monsterList } from '@dinorpg/core/models/monster/monsterList.js';

import weightedRandom from './weightedRandom.js';

export type MonsterGroup = { monsters: MonsterFiche[]; odds: number };

/** Comes as a whole, whatever the level and the number of Dinoz in front of it. */
export const comesWhole = (monster: MonsterFiche) => !!monster.pack || !!monster.escort;

/** Every group a monster can come in: how many of its kind, and with whom. */
export function monsterGroups(monster: MonsterFiche): MonsterGroup[] {
	const groups = (monster.groups ?? [{ quantity: 0, odds: 1 }]).map(({ quantity, odds }) => ({
		monsters: Array.from({ length: 1 + quantity }, () => monster),
		odds
	}));
	const { escort } = monster;
	if (!escort) return groups;
	return groups.flatMap(group =>
		escort.groups.map(({ quantity, odds }) => ({
			monsters: [...group.monsters, ...Array.from({ length: quantity }, () => monsterList[escort.monster])],
			odds: group.odds * odds
		}))
	);
}

/** Leaves out the monsters that no longer fit in the level left, unless they come as a whole. */
export function fitMonsterGroup(monsters: MonsterFiche[], levelLeft: number): MonsterFiche[] {
	if (comesWhole(monsters[0])) return monsters;
	const fitting: MonsterFiche[] = [];
	for (const monster of monsters) {
		fitting.push(monster);
		levelLeft -= monster.level;
		if (levelLeft <= 0) break;
	}
	return fitting;
}

/** Draws the group a monster comes in. */
export function drawMonsterGroup(monster: MonsterFiche, levelLeft: number, rng?: () => number): MonsterFiche[] {
	if (!monster.groups && !monster.escort) return [monster];
	return fitMonsterGroup(weightedRandom(monsterGroups(monster), rng).monsters, levelLeft);
}
