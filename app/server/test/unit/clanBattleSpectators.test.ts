import { expect, it } from 'vitest';

import { closeClanBattleSpectators, watchClanBattle } from '../../src/Clan/Service/clanBattleSpectators.js';

it('counts each spectator once, per battle, and drops whoever stops asking for the board', () => {
	const start = 1_000_000;
	expect(watchClanBattle(1, 'ana', false, start)).toBe(1);
	// The same person again, from another tab or on the next refresh.
	expect(watchClanBattle(1, 'ana', false, start + 10_000)).toBe(1);
	expect(watchClanBattle(1, 'luis', false, start + 10_000)).toBe(2);
	expect(watchClanBattle(2, 'eva', false, start + 10_000)).toBe(1);
	// Ana closed the page: one late request is forgiven, two are not.
	expect(watchClanBattle(1, 'luis', false, start + 35_000)).toBe(2);
	expect(watchClanBattle(1, 'luis', false, start + 35_001)).toBe(1);

	closeClanBattleSpectators(1);
	expect(watchClanBattle(1, 'ana', false, start + 36_000)).toBe(1);
});

it('leaves out the members of the two clans, who still see the count', () => {
	expect(watchClanBattle(3, 'miembro', true, 0)).toBe(0);
	expect(watchClanBattle(3, 'ana', false, 0)).toBe(1);
	expect(watchClanBattle(3, 'miembro', true, 1)).toBe(1);
	expect(watchClanBattle(3, 'ana', true, 2)).toBe(0);
});
