import { describe, expect, it } from 'vitest';

import {
	CLAN_HEROIC_ACTIONS,
	CLAN_MORALE_MAX,
	clanMoraleAfter,
	pickClanHeroicAction
} from '../../src/models/clan/clanHeroics.js';

describe('morale of a castle', () => {
	it('is full after four assaults driven back, and goes no further', () => {
		let morale = 0;
		for (let defence = 1; defence <= 4; defence++) {
			expect(morale).toBeLessThan(CLAN_MORALE_MAX);
			morale = clanMoraleAfter(morale, { damage: 0, heroic: false });
		}
		expect(morale).toBe(CLAN_MORALE_MAX);
		expect(clanMoraleAfter(morale, { damage: 0, heroic: false })).toBe(CLAN_MORALE_MAX);
	});

	it('neither rises nor drops when the wall is hit, and a heroic action spends it', () => {
		expect(clanMoraleAfter(50, { damage: 6, heroic: false })).toBe(50);
		expect(clanMoraleAfter(100, { damage: 0, heroic: true })).toBe(0);
	});

	it('may bring any of the ten heroic actions', () => {
		const picked = CLAN_HEROIC_ACTIONS.map((_, index) => pickClanHeroicAction(() => (index + 0.5) / 10));
		expect(picked).toEqual([...CLAN_HEROIC_ACTIONS]);
		expect(pickClanHeroicAction(() => 0.999999)).toBe('braveArmor');
	});
});
