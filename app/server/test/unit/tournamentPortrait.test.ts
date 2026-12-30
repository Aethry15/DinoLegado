import { FighterType } from '@dinorpg/core/models/fight/fighterType.js';
import { describe, expect, it } from 'vitest';

import { firstSelectedDino, tournamentPortrait } from '../../src/Dojo/Service/tournamentPortrait.js';

const small = { id: 2, name: 'Luna', display: 'a' };
const first = { id: 89, name: 'Sol', display: 'b' };
const opponent = { id: 7, name: 'Mar', display: 'c' };
const fighters = [
	{ ...small, type: FighterType.DINOZ, attacker: true },
	{ ...opponent, type: FighterType.DINOZ, attacker: false }
];

describe('Interdojo team portrait', () => {
	it('uses selection order even when the database returns the lowest id first', () => {
		expect(firstSelectedDino([89, 2], [small, first])).toEqual(first);
		expect(firstSelectedDino([2, 89], [first, small])).toEqual(small);
		expect(firstSelectedDino([99, 2], [small])).toBeUndefined();
	});

	it('keeps the registration snapshot from pools to finals even on opposite sides', () => {
		const live = { ...first };
		const team = { representative: firstSelectedDino([89, 2], [small, live]), dinoz: [small] };
		expect(tournamentPortrait(team, fighters, true)).toEqual(first);
		live.display = 'changed';
		expect(tournamentPortrait(team, fighters, false)).toEqual(first);
		expect(tournamentPortrait(team, [], true)).toEqual(first);
	});

	it('retains historical portraits and empty slots for byes', () => {
		const legacy = { representative: null, dinoz: [first] };
		expect(tournamentPortrait(legacy, fighters, true)).toEqual(fighters[0]);
		expect(tournamentPortrait(null, fighters, false)).toEqual(fighters[1]);
		expect(tournamentPortrait(legacy, [], true)).toEqual(first);
		expect(tournamentPortrait(null, [], false)).toBeNull();
	});
});
