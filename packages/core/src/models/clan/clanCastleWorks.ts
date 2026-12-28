import { Ingredient } from '../ingredients/ingredientList.js';
import type { ClanWarCost } from './clanWar.js';

/**
 * The works of a clan's castle, with the names, prices, times and effects of DinoRPG's clan wars. There
 * are five lines of three levels each, carried out one at a time, and all is lost when the castle falls.
 */
export const CLAN_CASTLE_WORKS = ['armor', 'swamp', 'walls', 'builder', 'cage'] as const;
export type ClanCastleWork = (typeof CLAN_CASTLE_WORKS)[number];

const HOUR = 60 * 60 * 1000;
const MATERIALS = [
	Ingredient.FEUILLES_DE_PELINAE,
	Ingredient.TOUFFE_DE_FOURRURE,
	Ingredient.ENERGIE_FOUDRE,
	Ingredient.ENERGIE_AIR
] as const;

interface WorkLevel {
	hours: number;
	/** How many of each of the materials above. */
	price: readonly [number, number, number, number];
}

const LEVELS: Record<ClanCastleWork, readonly WorkLevel[]> = {
	armor: [
		{ hours: 6, price: [3, 3, 2, 2] },
		{ hours: 12, price: [17, 21, 7, 5] },
		{ hours: 24, price: [38, 74, 25, 13] }
	],
	swamp: [
		{ hours: 10, price: [1, 2, 0, 2] },
		{ hours: 30, price: [7, 8, 3, 2] },
		{ hours: 100, price: [29, 45, 15, 11] }
	],
	walls: [
		{ hours: 24, price: [7, 8, 2, 3] },
		{ hours: 24, price: [11, 17, 7, 5] },
		{ hours: 24, price: [18, 25, 11, 6] }
	],
	builder: [
		{ hours: 5, price: [3, 3, 2, 2] },
		{ hours: 20, price: [7, 8, 2, 3] },
		{ hours: 50, price: [17, 21, 7, 5] }
	],
	cage: [
		{ hours: 5, price: [9, 11, 5, 5] },
		{ hours: 20, price: [29, 45, 15, 11] },
		{ hours: 30, price: [53, 91, 40, 16] }
	]
};

/** Level reached in a line: the finished works are kept as a list with one entry for each level. */
export const clanCastleWorkLevel = (works: readonly string[], work: ClanCastleWork) =>
	works.filter(done => done === work).length;

/** What the next level of a line costs and takes, or null once the line is complete. */
export function nextClanCastleWork(
	works: readonly string[],
	work: ClanCastleWork
): { cost: ClanWarCost; ms: number } | null {
	const level = LEVELS[work][clanCastleWorkLevel(works, work)];
	if (!level) return null;
	return {
		cost: MATERIALS.map((ingredientId, index) => ({ ingredientId, quantity: level.price[index] })).filter(
			({ quantity }) => quantity > 0
		),
		ms: level.hours * HOUR
	};
}

/** Plates: life points each strike no longer takes off the wall. */
export const clanCastleArmor = (level: number) => level;

/**
 * Swamp: how much later the next assault of a Dinoz that attacks the castle comes. DinoRPG's 10 minutes
 * of rest became 15, 20 and 30; the 6 hours of this war grow in the same steps, at half their weight.
 */
export const clanCastleSwampDelay = (level: number) => [0, 1.5, 3, 6][level] * HOUR;

/** Fortifications: life points each level adds to the wall. */
export const CLAN_CASTLE_WALLS_LIFE = 50;

/** Builder: hours it takes to give the wall one life point back. */
export const clanCastleBuilderHours = (level: number) => [Infinity, 3, 2, 1][level];

/** Life points the builder gives back between two moments, however that time is cut up. */
export function clanCastleRepairs(works: readonly string[], from: number, to: number): number {
	const every = clanCastleBuilderHours(clanCastleWorkLevel(works, 'builder')) * HOUR;
	return Math.floor(to / every) - Math.floor(from / every);
}
