import { expect, it } from 'vitest';

import { closeClanBattleSpectators, watchClanBattle } from '../../src/Clan/Service/clanBattleSpectators.js';

it('counts each person once, per battle, and drops whoever stops asking for the board', () => {
	const start = 1_000_000;
	expect(watchClanBattle(1, 'ana', start)).toBe(1);
	// The same person again, from another tab or on the next refresh.
	expect(watchClanBattle(1, 'ana', start + 10_000)).toBe(1);
	expect(watchClanBattle(1, 'luis', start + 10_000)).toBe(2);
	expect(watchClanBattle(2, 'eva', start + 10_000)).toBe(1);
	// Ana closed the page: one late request is forgiven, two are not.
	expect(watchClanBattle(1, 'luis', start + 35_000)).toBe(2);
	expect(watchClanBattle(1, 'luis', start + 35_001)).toBe(1);

	closeClanBattleSpectators(1);
	expect(watchClanBattle(1, 'ana', start + 36_000)).toBe(1);
});
