import { describe, expect, it } from 'vitest';

import {
	canPostClanCastleGuard,
	CLAN_CASTLE_PLACES,
	CLAN_WAR_MAX_ASSAULTS,
	clanCastleCost,
	clanCastleManaMade,
	type ClanCastleState,
	clanWarArmyLevels,
	clanWarAssaults,
	type ClanWarContender,
	clanWarCostValue,
	clanWarDay,
	clanWarDeclarationBlock,
	clanWarDeclarationCost,
	clanWarGroupLevelLimit,
	clanWarGuardPlaces,
	clanWarLoot,
	clanWarPhase,
	clanWarQuota,
	clanWarRankValue,
	clanWarRecipe,
	clanWarSeasonDates,
	currentOrNextClanWarSeason,
	isClanWarDinozOut,
	isClanWarGroupAllowed,
	pickClanCastlePlace,
	pickClanWarDefenders,
	repairedClanCastleLife,
	settleClanCastle
} from '../../src/models/clan/clanWar.js';

const HOUR = 60 * 60 * 1000;
const at = (iso: string) => new Date(iso);

describe('season', () => {
	it.each([
		['2027-01-10T00:00:00Z', '2027-03-01T20:00:00.000Z'],
		['2027-03-29T19:59:59Z', '2027-03-01T20:00:00.000Z'],
		['2027-03-29T20:00:00Z', '2027-07-01T20:00:00.000Z'],
		['2027-11-15T00:00:00Z', '2027-11-01T20:00:00.000Z'],
		['2027-12-31T23:00:00Z', '2028-03-01T20:00:00.000Z']
	])('at %s it is the one starting %s', (now, start) => {
		expect(currentOrNextClanWarSeason(at(now)).startAt.toISOString()).toBe(start);
	});

	it('goes through truce, war and final assault', () => {
		const season = clanWarSeasonDates(at('2027-03-01T20:00:00Z'));
		const phaseAt = (hours: number) => clanWarPhase(season, new Date(season.startAt.getTime() + hours * HOUR));
		expect([-1, 0, 47, 48, 599, 600, 671, 672].map(phaseAt)).toEqual([
			'scheduled',
			'truce',
			'truce',
			'war',
			'war',
			'final',
			'final',
			'finished'
		]);
	});
});

describe('castle', () => {
	it('is never rebuilt where it has just fallen', () => {
		for (const previous of CLAN_CASTLE_PLACES) {
			for (const roll of [0, 0.5, 0.999]) {
				const place = pickClanCastlePlace(() => roll, previous);
				expect(CLAN_CASTLE_PLACES).toContain(place);
				expect(place).not.toBe(previous);
			}
		}
	});

	it('makes 4 mana an hour and nothing backwards in time', () => {
		expect(clanCastleManaMade(at('2027-03-02T00:00:00Z'), at('2027-03-02T01:30:00Z'))).toBe(6);
		expect(clanCastleManaMade(at('2027-03-02T01:00:00Z'), at('2027-03-02T00:00:00Z'))).toBe(0);
	});
});

describe('the castle as time goes by', () => {
	const season = clanWarSeasonDates(at('2027-03-01T20:00:00Z'));
	const castle = (changes: Partial<ClanCastleState> = {}): ClanCastleState => ({
		placeId: CLAN_CASTLE_PLACES[0],
		life: 300,
		maxLife: 300,
		castleMana: 100,
		savedMana: 0,
		settledAt: at('2027-03-04T20:00:00Z'),
		rebuildAt: null,
		protectedUntil: null,
		...changes
	});
	const settle = (state: ClanCastleState, now: string) => settleClanCastle(state, season, at(now), () => 0);

	it('makes mana, and the King puts 5 % away at midnight', () => {
		expect(settle(castle(), '2027-03-04T23:00:00Z')).toMatchObject({ castleMana: 112, savedMana: 0 });
		const next = settle(castle(), '2027-03-05T01:00:00Z');
		expect(next.castleMana).toBeCloseTo(116 * 0.95 + 4);
		expect(next.savedMana).toBeCloseTo(116 * 0.05);
	});

	it('gives the same result however often it is brought up to date', () => {
		let often = castle({ rebuildAt: at('2027-03-05T06:30:00Z'), life: 0 });
		for (let hour = 21; hour < 21 + 72; hour++) {
			often = settle(often, new Date(Date.UTC(2027, 2, 4, hour, 17)).toISOString());
		}
		const once = settle(castle({ rebuildAt: at('2027-03-05T06:30:00Z'), life: 0 }), often.settledAt.toISOString());
		expect(once.castleMana).toBeCloseTo(often.castleMana);
		expect(once.savedMana).toBeCloseTo(often.savedMana);
		expect({ ...once, castleMana: 0, savedMana: 0 }).toEqual({ ...often, castleMana: 0, savedMana: 0 });
	});

	it('makes nothing in ruins, then stands again elsewhere, whole and protected', () => {
		const ruins = castle({ life: 0, rebuildAt: at('2027-03-04T23:00:00Z') });
		expect(settle(ruins, '2027-03-04T22:59:00Z')).toMatchObject({ castleMana: 100, life: 0 });
		const rebuilt = settle(ruins, '2027-03-04T23:30:00Z');
		expect(rebuilt).toMatchObject({ castleMana: 102, life: 300, rebuildAt: null });
		expect(rebuilt.placeId).not.toBe(ruins.placeId);
		expect(rebuilt.protectedUntil?.toISOString()).toBe('2027-03-05T23:00:00.000Z');
	});

	it('gets back half of the life lost when repaired, but not while in ruins', () => {
		expect([300, 99, 12].map(life => repairedClanCastleLife(castle({ life })))).toEqual([300, 200, 156]);
		expect(repairedClanCastleLife(castle({ life: 0, rebuildAt: at('2027-03-06T00:00:00Z') }))).toBe(0);
	});

	it('keeps everything at stake in the final assault and stops when the season ends', () => {
		const last = settle(castle({ settledAt: at('2027-03-27T20:00:00Z') }), '2027-04-20T00:00:00Z');
		expect(last).toMatchObject({ castleMana: 100 + 48 * 4, savedMana: 0, settledAt: season.endAt });
	});
});

describe('fairness between clans', () => {
	it('gives both sides the Dinoz the smaller clan can bring', () => {
		expect(clanWarQuota(5, 30)).toBe(15);
		expect(clanWarQuota(30, 5)).toBe(15);
		expect(clanWarQuota(1, 1)).toBe(9);
		expect(clanWarQuota(40, 40)).toBe(45);
	});

	it('gives the guards places of their own, one for every three raiders', () => {
		expect([9, 12, 30, 45].map(clanWarGuardPlaces)).toEqual([3, 4, 10, 15]);
	});

	it('limits how strong an attacking group is, but always lets a lone Dinoz attack', () => {
		const limit = clanWarGroupLevelLimit([20, 20, 20]);
		expect(limit).toBe(78);
		expect(isClanWarGroupAllowed([26, 26, 26], limit)).toBe(true);
		expect(isClanWarGroupAllowed([50, 50], limit)).toBe(false);
		expect(isClanWarGroupAllowed([80], limit)).toBe(true);
	});

	it('sends as many defenders as attackers, from 3 to 5, in the order of the clan', () => {
		const guards = Array.from({ length: 8 }, (_, id) => ({ id, level: 10 }));
		const ids = (attackers: number[]) => pickClanWarDefenders(guards, attackers).map(guard => guard.id);
		expect(ids([40])).toEqual([0, 1, 2]);
		expect(ids([20, 20, 20, 20])).toEqual([0, 1, 2, 3]);
		expect(ids([20, 20, 20, 20, 20, 20])).toEqual([0, 1, 2, 3, 4]);
	});

	it('never lets the defence be over 1.3 times as strong as the attack', () => {
		const guards = [60, 30, 12, 9].map(level => ({ level }));
		expect(pickClanWarDefenders(guards, [20, 20]).map(guard => guard.level)).toEqual([30, 12, 9]);
	});

	it('sends the weakest guard alone when every one of them is too strong', () => {
		expect(pickClanWarDefenders([{ level: 60 }, { level: 45 }], [10])).toEqual([{ level: 45 }]);
		expect(pickClanWarDefenders([], [10])).toEqual([]);
	});

	it('asks every active player for the same, whatever the size of the clan', () => {
		const each = (players: number) => clanWarCostValue(clanCastleCost(players)) / players;
		expect(each(10)).toBeGreaterThan(700);
		expect(each(10)).toBeLessThan(900);
		expect(Math.abs(each(30) - each(10))).toBeLessThan(60);
		expect(clanCastleCost(1).every(({ quantity }) => quantity >= 1)).toBe(true);
	});

	it('charges more to go for a richer castle', () => {
		const value = (mana: number) => clanWarCostValue(clanWarDeclarationCost(mana, 10));
		expect(value(100)).toBeCloseTo(value(0));
		expect(value(2_000) / 50_000).toBeCloseTo(1, 1);
	});
});

describe('daily recipe', () => {
	const today = clanWarDay(at('2027-03-05T23:59:59Z'));

	it('is the same for everyone all day, with three different ingredients', () => {
		for (let day = today; day < today + 200; day++) {
			expect(new Set(clanWarRecipe(day, 10).map(({ ingredientId }) => ingredientId)).size).toBe(3);
		}
		expect(clanWarDay(at('2027-03-05T00:00:00Z'))).toBe(today);
		expect(clanWarDay(at('2027-03-06T00:00:00Z'))).toBe(today + 1);
		expect(clanWarRecipe(today, 10)).toEqual(clanWarRecipe(today, 10));
	});

	it('changes from one day to the next', () => {
		const recipes = Array.from({ length: 28 }, (_, day) => JSON.stringify(clanWarRecipe(today + day, 10)));
		expect(new Set(recipes).size).toBeGreaterThan(20);
	});

	it('costs about the same every day', () => {
		for (let day = today; day < today + 200; day++) {
			const value = clanWarCostValue(clanWarRecipe(day, 10));
			expect(value).toBeGreaterThan(5_000);
			expect(value).toBeLessThan(7_000);
		}
	});
});

describe('assaults', () => {
	const since = at('2027-03-03T00:00:00Z');
	const after = (hours: number) => new Date(since.getTime() + hours * HOUR);

	it('earns one every 6 hours and keeps the time already waited', () => {
		expect(clanWarAssaults(0, since, after(5))).toEqual({ assaults: 0, since });
		expect(clanWarAssaults(0, since, after(8))).toEqual({ assaults: 1, since: after(6) });
	});

	it('never keeps more than 3', () => {
		expect(clanWarAssaults(1, since, after(90))).toEqual({ assaults: CLAN_WAR_MAX_ASSAULTS, since: after(90) });
		expect(clanWarAssaults(3, since, after(2))).toEqual({ assaults: CLAN_WAR_MAX_ASSAULTS, since: after(2) });
	});
});

describe('loot', () => {
	const assault = {
		castleMana: 1_000,
		damage: 150,
		maxLife: 300,
		fell: false,
		ownMana: 500,
		rivalMana: 500,
		earlierVictories: 0
	};

	it('follows the damage done to the wall', () => {
		expect(clanWarLoot(assault)).toEqual({ lost: 125, won: 125 });
		expect(clanWarLoot({ ...assault, damage: 0 })).toEqual({ lost: 0, won: 0 });
	});

	it('adds a bonus to bring the castle down', () => {
		expect(clanWarLoot({ ...assault, damage: 300, fell: true }).lost).toBeCloseTo(350);
	});

	it('pays less and less for beating the same clan again', () => {
		const lost = [0, 1, 2, 3, 9].map(earlierVictories => clanWarLoot({ ...assault, earlierVictories }).lost);
		expect(lost).toEqual([125, 62.5, 31.25, 0, 0]);
	});

	it('pays more against a stronger clan and less against a weaker one, within limits', () => {
		expect(clanWarRankValue(0, 100_000)).toBe(1.5);
		expect(clanWarRankValue(100_000, 0)).toBe(0.5);
		expect(clanWarRankValue(1_000, 1_000)).toBe(1);
	});
});

describe('declaring a war', () => {
	const now = at('2027-03-05T00:00:00Z');
	const clan = (clanId: number, changes: Partial<ClanWarContender> = {}): ClanWarContender => ({
		clanId,
		castleMana: 400,
		savedMana: 100,
		standing: true,
		protectedUntil: null,
		declared: false,
		received: false,
		...changes
	});
	const block = (
		own: Partial<ClanWarContender>,
		rival: Partial<ClanWarContender>,
		context: Partial<Parameters<typeof clanWarDeclarationBlock>[2]> = {}
	) => clanWarDeclarationBlock(clan(1, own), clan(2, rival), { phase: 'war', now, atWarTogether: false, ...context });

	it('is open between two free clans, even for one that is already besieged', () => {
		expect(block({}, {})).toBeNull();
		expect(block({ received: true }, { declared: true })).toBeNull();
		expect(block({}, {}, { phase: 'final' })).toBeNull();
	});

	it.each([
		['phase', {}, {}, { phase: 'truce' as const }],
		['sameClan', {}, { clanId: 1 }, {}],
		['ownCastle', { standing: false }, {}, {}],
		['rivalCastle', {}, { standing: false }, {}],
		['alreadyDeclared', { declared: true }, {}, {}],
		['alreadyAtWar', {}, {}, { atWarTogether: true }],
		['rivalBusy', {}, { received: true }, {}],
		['rivalProtected', {}, { protectedUntil: new Date(now.getTime() + 1) }, {}],
		['rivalTooSmall', { castleMana: 1_000 }, {}, {}]
	])('is refused: %s', (reason, own, rival, context) => {
		expect(block(own, rival, context)).toBe(reason);
	});

	it('opens again once the protection is over', () => {
		expect(block({}, { protectedUntil: now })).toBeNull();
	});
});

describe('guards of a player', () => {
	it('come back after a rest, unlike the raiders', () => {
		const back = at('2027-03-05T12:00:00Z');
		const before = new Date(back.getTime() - 1);
		expect(isClanWarDinozOut({ fallen: true, recoversAt: back }, before)).toBe(true);
		expect(isClanWarDinozOut({ fallen: true, recoversAt: back }, back)).toBe(false);
		expect(isClanWarDinozOut({ fallen: true, recoversAt: null }, back)).toBe(true);
		expect(isClanWarDinozOut({ fallen: false, recoversAt: null }, back)).toBe(false);
	});

	it('take up places among the 3 Dinoz a player may use in each war', () => {
		expect(canPostClanCastleGuard(1, [], [])).toBe(true);
		expect(canPostClanCastleGuard(4, [1, 2, 3], [])).toBe(false);
		expect(canPostClanCastleGuard(4, [], [[1, 2, 3]])).toBe(false);
		expect(canPostClanCastleGuard(4, [1], [[1, 2]])).toBe(true);
		expect(canPostClanCastleGuard(4, [1], [[2, 3]])).toBe(false);
	});

	it('are welcome when they may defend in the other war', () => {
		expect(canPostClanCastleGuard(4, [], [[1, 2, 3], []])).toBe(true);
		// A Dinoz that already fought does not take a new place.
		expect(canPostClanCastleGuard(3, [], [[1, 2, 3]])).toBe(true);
	});
});

describe('army levels', () => {
	it('takes the highest levels each player may bring, up to the quota', () => {
		expect(clanWarArmyLevels([[10, 50, 40, 30], [20]], 3)).toEqual([50, 40, 30]);
	});
});
