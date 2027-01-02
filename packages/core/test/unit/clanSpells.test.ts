import { describe, expect, it } from 'vitest';

import { clanMoraleAfter, clanMoraleGain } from '../../src/models/clan/clanHeroics.js';
import {
	castClanSpellOn,
	CLAN_SPELLS,
	clanCastleColor,
	clanSpellBlock,
	type ClanSpellBook,
	clanSpellDefenders,
	clanSpellGold,
	clanSpellsInAssault,
	clanSpellsLeft,
	isLastingClanSpell
} from '../../src/models/clan/clanSpells.js';
import { pickClanWarDefenders } from '../../src/models/clan/clanWar.js';

const EMPTY: ClanSpellBook = { spells: [], spellDay: null, daySpells: [] };

describe('spells of a castle', () => {
	it('keep the prices of DinoRPG, and four of them last', () => {
		expect(Object.fromEntries(CLAN_SPELLS.map(spell => [spell, clanSpellGold(spell)]))).toEqual({
			mercenaries: 10_000,
			drought: 5_000,
			overload: 5_000,
			terror: 5_000,
			mirror: 5_000,
			abomination: 5_000,
			reinforcements: 30_000,
			victoryWind: 40_000,
			red: 20_000,
			black: 50_000
		});
		expect(CLAN_SPELLS.filter(isLastingClanSpell)).toEqual(['reinforcements', 'victoryWind', 'red', 'black']);
	});

	it('of a single use may be cast once a day each, and pile up', () => {
		const first = castClanSpellOn(EMPTY, 'drought', 10);
		expect(clanSpellBlock(first, 'drought', 10)).toBe('today');
		expect(clanSpellBlock(first, 'overload', 10)).toBeNull();
		const both = castClanSpellOn(first, 'overload', 10);
		expect(both.daySpells).toEqual(['drought', 'overload']);
		expect(clanSpellBlock(both, 'drought', 11)).toBeNull();
		const next = castClanSpellOn(both, 'drought', 11);
		expect(next).toEqual({ spells: ['drought', 'overload', 'drought'], spellDay: 11, daySpells: ['drought'] });
		expect(clanSpellsLeft(next.spells, ['drought'])).toEqual(['overload', 'drought']);
		expect(clanSpellsLeft(next.spells, ['mirror'])).toEqual(next.spells);
	});

	it('that last are cast only once', () => {
		const painted = castClanSpellOn(EMPTY, 'red', 10);
		expect(clanSpellBlock(painted, 'red', 11)).toBe('active');
		expect(clanSpellBlock(painted, 'black', 10)).toBeNull();
	});

	it('never put two of the decisive ones in the same assault', () => {
		const all = ['terror', 'drought', 'mercenaries', 'abomination', 'mirror', 'red'];
		const group = { attackers: 5, spare: 2 };
		// The first one cast goes first, and the harmless ones always work.
		expect(clanSpellsInAssault(all, group)).toEqual(['drought', 'terror', 'mirror', 'red']);
		expect(clanSpellsInAssault(clanSpellsLeft(all, ['terror']), group)).toEqual([
			'mercenaries',
			'drought',
			'mirror',
			'red'
		]);
		expect(clanSpellsInAssault([...all, 'reinforcements'], group)).toEqual([
			'drought',
			'mirror',
			'reinforcements',
			'red'
		]);
		// One that would do nothing leaves its turn to the next.
		expect(clanSpellsInAssault(all, { attackers: 1, spare: 2 })).toContain('mercenaries');
		expect(clanSpellsInAssault([...all, 'reinforcements'], { attackers: 1, spare: 0 })).toContain('abomination');
		expect(clanSpellsInAssault(['terror', 'mercenaries'], { attackers: 1, spare: 0 })).toEqual([]);
	});

	it('bring more guards, more morale and another color', () => {
		const guards = Array.from({ length: 20 }, (_, index) => index);
		expect(clanSpellDefenders(['mercenaries', 'drought'])).toBe(1);
		expect(clanSpellDefenders(['reinforcements'])).toBe(1);
		expect(clanSpellDefenders(['terror', 'abomination'])).toBe(0);
		expect(pickClanWarDefenders(guards, 1, 3)).toHaveLength(6);
		expect(pickClanWarDefenders(guards, 6, 3)).toHaveLength(9);
		expect(pickClanWarDefenders(guards, 6)).toHaveLength(6);

		expect(clanMoraleGain([])).toBe(25);
		const gain = clanMoraleGain(['victoryWind']);
		expect(clanMoraleAfter(25, { damage: 0, heroic: false }, gain)).toBe(75);
		expect(clanMoraleAfter(75, { damage: 0, heroic: false }, gain)).toBe(100);
		expect(clanMoraleAfter(75, { damage: 6, heroic: false }, gain)).toBe(75);

		expect([[], ['red'], ['black'], ['black', 'red']].map(clanCastleColor)).toEqual([0, 1, 2, 2]);
	});
});
