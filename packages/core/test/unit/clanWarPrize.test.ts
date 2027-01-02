import { expect, it } from 'vitest';

import { clanWarPrize } from '../../src/models/clan/clanWarPrize.js';

it('gives every clan a prize, a little better the higher it ends', () => {
	const gold = [1, 2, 5, 6, 10, 11, 20, 21, 90].map(rank => clanWarPrize(rank).gold / 1_000);
	expect(gold).toEqual([650, 550, 550, 500, 500, 450, 450, 400, 400]);
	expect(clanWarPrize(1)).toEqual({ gold: 650_000, goldenNapodinos: 3, treasureTickets: 325 });
	expect(clanWarPrize(21)).toEqual({ gold: 400_000, goldenNapodinos: 1, treasureTickets: 200 });
});
