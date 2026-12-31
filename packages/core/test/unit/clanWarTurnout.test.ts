import { describe, expect, it } from 'vitest';

import {
	clanWarAllianceBlock,
	clanWarCauldronMana,
	clanWarPrize,
	clanWarTurnout
} from '../../src/models/clan/clanWarTurnout.js';

describe('turnout', () => {
	it('is the part of the active members who play, whatever the size of the clan', () => {
		expect(clanWarTurnout(6, 12)).toBe(0.5);
		expect(clanWarTurnout(3, 6)).toBe(0.5);
		expect(clanWarTurnout(0, 6)).toBe(0);
	});

	it('counts small clans as having five members and never goes over the whole', () => {
		expect(clanWarTurnout(1, 1)).toBe(0.2);
		expect(clanWarTurnout(8, 6)).toBe(1);
	});
});

describe('allies', () => {
	const clan = (clanId: number, ...allies: number[]) => ({ clanId, allies });

	it('fill the cauldron between both', () => {
		expect(clanWarCauldronMana(1, 1)).toBe(25);
		expect(clanWarCauldronMana(1, 0)).toBe(12.5);
		expect(clanWarCauldronMana(0, 0)).toBe(0);
	});

	it.each([
		['phase', clan(1), clan(2), false],
		['sameClan', clan(1), clan(1), true],
		['allied', clan(1, 2), clan(2, 1), true],
		['full', clan(1, 3, 4), clan(2), true],
		['rivalFull', clan(1, 3), clan(2, 4, 5), true],
		[null, clan(1, 3), clan(2, 4), true]
	] as const)('are refused because of %s', (reason, own, other, truce) => {
		expect(clanWarAllianceBlock(own, other, truce)).toBe(reason);
	});
});

it('gives every clan a prize, a little better the higher it ends', () => {
	const gold = [1, 2, 5, 6, 10, 11, 20, 21, 90].map(rank => clanWarPrize(rank).gold / 1_000);
	expect(gold).toEqual([650, 550, 550, 500, 500, 450, 450, 400, 400]);
	expect(clanWarPrize(1)).toEqual({ gold: 650_000, goldenNapodinos: 3, treasureTickets: 325 });
	expect(clanWarPrize(21)).toEqual({ gold: 400_000, goldenNapodinos: 1, treasureTickets: 200 });
});
