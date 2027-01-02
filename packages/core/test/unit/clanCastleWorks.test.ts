import { describe, expect, it } from 'vitest';

import {
	CLAN_CASTLE_WORKS,
	clanCastleArmor,
	clanCastleRepairs,
	clanCastleSwampDelay,
	clanCastleWorkLevel,
	nextClanCastleWork
} from '../../src/models/clan/clanCastleWorks.js';
import {
	BARE_CLAN_CASTLE,
	CLAN_WAR_REST_MS,
	CLAN_WAR_WALL_DAMAGE,
	type ClanCastleState,
	clanWarSeasonDates,
	settleClanCastle
} from '../../src/models/clan/clanWar.js';
import { Ingredient } from '../../src/models/ingredients/ingredientList.js';

const HOUR = 60 * 60 * 1000;
const START = new Date('2027-02-01T20:00:00Z');
const at = (hours: number) => new Date(START.getTime() + hours * HOUR);
const castle = (changes: Partial<ClanCastleState> = {}): ClanCastleState => ({
	...BARE_CLAN_CASTLE,
	placeId: 1,
	life: 300,
	castleMana: 100,
	honor: 100,
	settledAt: at(1),
	offeringDay: null,
	missedOfferings: 0,
	ruinedAt: null,
	rebuildAt: null,
	protectedUntil: null,
	spells: [],
	reinforcedUntil: null,
	...changes
});
const settle = (state: ClanCastleState, hours: number) =>
	settleClanCastle(state, clanWarSeasonDates(START), at(hours), () => 0);

describe('works of the castle', () => {
	it('have three levels, each one dearer than the last', () => {
		for (const work of CLAN_CASTLE_WORKS) {
			const works: string[] = [];
			let before = 0;
			for (let level = 0; level < 3; level++) {
				const next = nextClanCastleWork(works, work)!;
				const total = next.cost.reduce((sum, { quantity }) => sum + quantity, 0);
				expect(total).toBeGreaterThan(before);
				before = total;
				works.push(work);
			}
			expect(nextClanCastleWork(works, work)).toBeNull();
			expect(clanCastleWorkLevel([...works, 'other'], work)).toBe(3);
		}
	});

	it('cost what they did in DinoRPG', () => {
		expect(nextClanCastleWork(['armor'], 'armor')).toEqual({
			cost: [
				{ ingredientId: Ingredient.FEUILLES_DE_PELINAE, quantity: 17 },
				{ ingredientId: Ingredient.TOUFFE_DE_FOURRURE, quantity: 21 },
				{ ingredientId: Ingredient.ENERGIE_FOUDRE, quantity: 7 },
				{ ingredientId: Ingredient.ENERGIE_AIR, quantity: 5 }
			],
			ms: 12 * HOUR
		});
		// The puddle takes no lightning energy at all.
		expect(nextClanCastleWork([], 'swamp')?.cost).toHaveLength(3);
	});

	it('make raiders rest for as long as in DinoRPG', () => {
		const minutes = [0, 1, 2, 3].map(level => (CLAN_WAR_REST_MS + clanCastleSwampDelay(level)) / 60_000);
		expect(minutes).toEqual([10, 15, 20, 30]);
	});

	it('blunt each strike by 10, 20 and 30 %, as in DinoRPG', () => {
		const shares = [1, 2, 3].map(level => clanCastleArmor(level) / CLAN_WAR_WALL_DAMAGE);
		expect(shares).toEqual([0.1, 0.2, 0.3]);
	});

	it('are finished in their time and no sooner', () => {
		const building = castle({ work: 'armor', workReadyAt: at(7) });
		expect(settle(building, 6.9)).toMatchObject({ works: [], work: 'armor' });
		expect(settle(building, 7)).toMatchObject({ works: ['armor'], work: null, workReadyAt: null });
	});

	it('add 50 life points to the wall, broken or not', () => {
		const building = castle({ life: 120, work: 'walls', workReadyAt: at(25) });
		expect(settle(building, 26)).toMatchObject({ life: 170, maxLife: 350, works: ['walls'] });
	});

	it.each([
		[1, 16],
		[2, 24],
		[3, 48]
	])('with a builder of level %i, give back %i life points in 48 hours', (level, repaired) => {
		const works = Array.from({ length: level }, () => 'builder');
		expect(settle(castle({ life: 100, works }), 49).life).toBe(100 + repaired);
		expect(settle(castle({ life: 299, works }), 49).life).toBe(300);
		expect(settle(castle({ life: 0, works, ruinedAt: at(1), rebuildAt: at(100) }), 49).life).toBe(0);
	});

	it('repair the same however often the castle is brought up to date', () => {
		let often = castle({ life: 50, works: ['builder'], work: 'builder', workReadyAt: at(21) });
		const once = settle(often, 80);
		for (let hours = 1.4; hours < 80; hours += 0.7) often = settle(often, hours);
		expect(settle(often, 80)).toMatchObject({ life: once.life, works: once.works });
		expect(clanCastleRepairs([], 0, 1_000 * HOUR)).toBe(0);
	});
});
