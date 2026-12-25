import { GameEvent } from '@dinorpg/core/models/game/gameEvents.js';
import type { MonsterFiche } from '@dinorpg/core/models/monster/monsterFiche.js';

import { drawMonsterGroup, fitMonsterGroup, monsterGroups } from '../../utils/fight/monsterGroup.js';
import weightedRandom from '../../utils/fight/weightedRandom.js';

type Entry = { monster: MonsterFiche; odds: number };
const levelOf = (monsters: MonsterFiche[]) => monsters.reduce((total, { level }) => total + level, 0);
const isPiglou = (monster: MonsterFiche) => monster.events?.includes(GameEvent.CHRISTMAS) ?? false;

export function boostChristmasEncounter(
	entries: Entry[],
	levelBudget: number,
	levelStep: number,
	original: readonly MonsterFiche[],
	drawOriginal: () => MonsterFiche[],
	rng: () => number = Math.random
): readonly MonsterFiche[] {
	if (original.some(isPiglou) || !entries.some(({ monster }) => isPiglou(monster))) return original;
	const totalWeight = entries.reduce((total, entry) => total + entry.odds, 0);
	const memo = new Map<number, number>();
	function probability(remaining: number): number {
		if (remaining <= 0) return 0;
		const known = memo.get(remaining);
		if (known !== undefined) return known;
		let result = 0;
		for (const { monster, odds } of entries) {
			if (isPiglou(monster)) result += odds / totalWeight;
			else if (!monster.special) {
				const groups = monsterGroups(monster);
				const groupWeight = groups.reduce((sum, group) => sum + group.odds, 0);
				for (const group of groups) {
					result +=
						(odds / totalWeight) *
						(group.odds / groupWeight) *
						probability(remaining - levelOf(group.monsters) - levelStep);
				}
			}
		}
		memo.set(remaining, result);
		return result;
	}
	const baseline = probability(levelBudget);
	if (baseline <= 0 || baseline >= 1) return original;
	const target = Math.min(1, 1.5 * baseline);
	if (rng() >= (target - baseline) / (1 - baseline)) return original;

	// Choose from the original encounter distribution conditioned on reaching a Piglou.
	// Weighting reachable branches avoids an unbounded number of repeated full draws.
	const result: MonsterFiche[] = [];
	let remaining = levelBudget;
	while (remaining > 0) {
		const choices = entries.flatMap<Entry & { group?: MonsterFiche[] }>(({ monster, odds }) => {
			if (isPiglou(monster)) return [{ monster, group: undefined, odds }];
			if (monster.special) return [];
			const groups = monsterGroups(monster);
			const total = groups.reduce((sum, group) => sum + group.odds, 0);
			return groups
				.map(group => ({
					monster,
					group: group.monsters,
					odds: ((odds * group.odds) / total) * probability(remaining - levelOf(group.monsters) - levelStep)
				}))
				.filter(choice => choice.odds > 0);
		});
		const chosen = weightedRandom(choices, rng);
		const group = chosen.group
			? fitMonsterGroup(chosen.group, remaining)
			: drawMonsterGroup(chosen.monster, remaining, rng);
		result.push(...group);
		remaining -= levelOf(group) + levelStep;
		if (isPiglou(chosen.monster)) {
			if (!chosen.monster.special && remaining > 0)
				result.push(...drawOriginalSuffix(entries, remaining, levelStep, rng));
			return result;
		}
	}
	return drawOriginal();
}

function drawOriginalSuffix(entries: Entry[], remaining: number, step: number, rng: () => number): MonsterFiche[] {
	const monsters: MonsterFiche[] = [];
	while (remaining > 0) {
		const { monster } = weightedRandom(entries, rng);
		const group = drawMonsterGroup(monster, remaining, rng);
		monsters.push(...group);
		remaining -= levelOf(group);
		if (monster.special) break;
		remaining -= step;
	}
	return monsters;
}
