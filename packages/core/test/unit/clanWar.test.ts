import { describe, expect, it } from 'vitest';

import {
	BARE_CLAN_CASTLE,
	CLAN_CASTLE_PLACES,
	clanCastleCost,
	clanCastleHasteCost,
	clanCastleManaMade,
	type ClanCastleState,
	clanWarBricksMana,
	type ClanWarContender,
	clanWarCostValue,
	clanWarDay,
	clanWarDeclarationBlock,
	clanWarDeclarationCost,
	clanWarHonor,
	clanWarHonorAfter,
	clanWarLoot,
	clanWarOffering,
	clanWarPhase,
	clanWarSeasonDates,
	clanWarTollTonight,
	currentOrNextClanWarSeason,
	isClanWarDinozOut,
	pickClanCastlePlace,
	pickClanWarDefenders,
	repairedClanCastleLife,
	settleClanCastle
} from '../../src/models/clan/clanWar.js';

const HOUR = 60 * 60 * 1000;
const at = (iso: string) => new Date(iso);

describe('season', () => {
	it.each([
		['2027-01-10T00:00:00Z', '2027-02-01T20:00:00.000Z'],
		['2027-03-01T19:59:59Z', '2027-02-01T20:00:00.000Z'],
		['2027-03-01T20:00:00Z', '2027-07-01T20:00:00.000Z'],
		['2027-11-15T00:00:00Z', '2027-11-01T20:00:00.000Z'],
		['2027-12-31T23:00:00Z', '2028-02-01T20:00:00.000Z']
	])('at %s it is the one starting %s', (now, start) => {
		expect(currentOrNextClanWarSeason(at(now)).startAt.toISOString()).toBe(start);
	});

	it('goes from the truce to the war, and the war lasts to the end', () => {
		const season = clanWarSeasonDates(at('2027-02-01T20:00:00Z'));
		const phaseAt = (hours: number) => clanWarPhase(season, new Date(season.startAt.getTime() + hours * HOUR));
		expect([-1, 0, 47, 48, 671, 672].map(phaseAt)).toEqual(['scheduled', 'truce', 'truce', 'war', 'war', 'finished']);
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

	it('makes one mana every two minutes and nothing backwards in time', () => {
		expect(clanCastleManaMade(at('2027-03-02T00:00:00Z'), at('2027-03-02T00:02:00Z'))).toBe(1);
		expect(clanCastleManaMade(at('2027-03-02T01:00:00Z'), at('2027-03-02T00:00:00Z'))).toBe(0);
	});
});

describe('the castle as time goes by', () => {
	const season = clanWarSeasonDates(at('2027-02-01T20:00:00Z'));
	const castle = (changes: Partial<ClanCastleState> = {}): ClanCastleState => ({
		...BARE_CLAN_CASTLE,
		placeId: CLAN_CASTLE_PLACES[0],
		life: 300,
		castleMana: 100,
		honor: 100,
		settledAt: at('2027-02-04T20:00:00Z'),
		offeringDay: null,
		missedOfferings: 0,
		ruinedAt: null,
		rebuildAt: null,
		protectedUntil: null,
		spells: [],
		reinforcedUntil: null,
		...changes
	});
	/** One that fell when its mana was last counted and, if paid for, will stand again at the given time. */
	const ruins = (rebuildAt?: string, changes: Partial<ClanCastleState> = {}) =>
		castle({ life: 0, ruinedAt: at('2027-02-04T20:00:00Z'), rebuildAt: rebuildAt ? at(rebuildAt) : null, ...changes });
	const settle = (state: ClanCastleState, now: string) => settleClanCastle(state, season, at(now), () => 0);

	it('loses its reinforcements, and no other spell, when their day is over', () => {
		const reinforcedUntil = at('2027-02-05T20:00:00Z');
		const reinforced = castle({ spells: ['drought', 'reinforcements', 'red'], reinforcedUntil });
		expect(settle(reinforced, '2027-02-05T19:59:00Z')).toMatchObject({ spells: reinforced.spells, reinforcedUntil });
		expect(settle(reinforced, '2027-02-05T20:00:00Z')).toMatchObject({
			spells: ['drought', 'red'],
			reinforcedUntil: null
		});
	});

	it('gives the King 1 % more of its mana each midnight without an offering, up to 5 %', () => {
		expect(settle(castle(), '2027-02-04T23:00:00Z')).toMatchObject({ castleMana: 190, missedOfferings: 0 });
		const mana = (day: number) => settle(castle(), `2027-02-${String(day).padStart(2, '0')}T00:00:00Z`).castleMana;
		expect(mana(5)).toBeCloseTo(220 * 0.99);
		const shares = [6, 7, 8, 9, 10, 11].map(day => 1 - mana(day) / (mana(day - 1) + 24 * 30));
		for (const [index, share] of [0.02, 0.03, 0.04, 0.05, 0.05, 0.05].entries()) {
			expect(shares[index]).toBeCloseTo(share);
		}
	});

	it('gives him nothing the day the offering comes, and the count starts again', () => {
		const offeringDay = clanWarDay(at('2027-02-04T20:00:00Z'));
		const late = castle({ offeringDay, missedOfferings: 3 });
		expect(settle(late, '2027-02-05T00:00:00Z')).toMatchObject({ castleMana: 220, missedOfferings: 0 });
		expect(settle(late, '2027-02-06T00:00:00Z').castleMana).toBeCloseTo(940 * 0.99);
	});

	it('owes him nothing during the truce, in ruins or once the season is about to end', () => {
		const truce = castle({ settledAt: at('2027-02-01T20:00:00Z') });
		expect(settle(truce, '2027-02-03T01:00:00Z')).toMatchObject({ castleMana: 100 + 29 * 30, missedOfferings: 0 });
		const fallen = ruins(undefined, { missedOfferings: 2 });
		expect(settle(fallen, '2027-02-06T02:00:00Z')).toMatchObject({ castleMana: 100, missedOfferings: 2 });

		const tonight = (now: string, changes: Partial<ClanCastleState> = {}) =>
			clanWarTollTonight(castle(changes), season, at(now));
		expect(tonight('2027-02-02T22:00:00Z')).toBe(0);
		expect(tonight('2027-02-03T22:00:00Z')).toBe(0.01);
		expect(tonight('2027-02-10T22:00:00Z', { missedOfferings: 2 })).toBe(0.03);
		expect(tonight('2027-02-10T22:00:00Z', { offeringDay: clanWarDay(at('2027-02-10T00:00:00Z')) })).toBe(0);
		expect(tonight('2027-02-10T22:00:00Z', { ruinedAt: at('2027-02-10T21:00:00Z') })).toBe(0);
		expect(tonight('2027-03-01T10:00:00Z')).toBe(0);
	});

	it('gives the same result however often it is brought up to date', () => {
		let often = ruins('2027-02-05T06:30:00Z');
		for (let hour = 21; hour < 21 + 72; hour++) {
			often = settle(often, new Date(Date.UTC(2027, 1, 4, hour, 17)).toISOString());
		}
		const once = settle(ruins('2027-02-05T06:30:00Z'), often.settledAt.toISOString());
		expect(once.castleMana).toBeCloseTo(often.castleMana);
		expect({ ...once, castleMana: 0 }).toEqual({ ...often, castleMana: 0 });
	});

	it('makes nothing in ruins, then stands again elsewhere, whole and protected', () => {
		const fallen = ruins('2027-02-04T23:00:00Z');
		expect(settle(fallen, '2027-02-04T22:59:00Z')).toMatchObject({ castleMana: 100, life: 0 });
		const rebuilt = settle(fallen, '2027-02-04T23:30:00Z');
		expect(rebuilt).toMatchObject({ castleMana: 115, honor: 100, life: 300, ruinedAt: null, rebuildAt: null });
		expect(rebuilt.placeId).not.toBe(fallen.placeId);
		expect(rebuilt.protectedUntil?.toISOString()).toBe('2027-02-05T23:00:00.000Z');
	});

	it('stays in ruins until paid for, and loses honor with each whole day', () => {
		const honor = (now: string, changes: Partial<ClanCastleState> = {}) => settle(ruins(undefined, changes), now).honor;
		expect(honor('2027-02-05T19:59:59Z')).toBe(100);
		expect(honor('2027-02-05T20:00:00Z')).toBe(90);
		expect(honor('2027-02-07T21:00:00Z')).toBe(70);
		expect(honor('2027-02-07T21:00:00Z', { honor: 15 })).toBe(0);
		expect(settle(ruins(), '2027-02-20T00:00:00Z')).toMatchObject({ castleMana: 100, life: 0, rebuildAt: null });

		// Brought up to date every hour, it loses the same; once paid for, no more.
		let often = ruins();
		for (let hour = 21; hour < 20 + 72; hour++) {
			often = settle(often, new Date(Date.UTC(2027, 1, 4, hour, 30)).toISOString());
		}
		expect(often.honor).toBe(80);
		const paid = { ...often, rebuildAt: at('2027-02-08T05:30:00Z') };
		expect(settle(paid, '2027-02-08T05:00:00Z').honor).toBe(80);
		expect(settle(paid, '2027-02-20T00:00:00Z')).toMatchObject({ honor: 80, life: 300, ruinedAt: null });
	});

	it('stands again at once when its time is brought forward to now', () => {
		const fallen = ruins('2027-02-04T20:00:00Z');
		expect(settle(fallen, '2027-02-04T20:00:00Z')).toMatchObject({ castleMana: 100, life: 300, rebuildAt: null });
		expect(settle(fallen, '2027-02-04T19:59:59Z').settledAt).toEqual(fallen.settledAt);
	});

	it('gets back half of the life lost when repaired, but not while in ruins', () => {
		expect([300, 99, 12].map(life => repairedClanCastleLife(castle({ life })))).toEqual([300, 200, 156]);
		expect(repairedClanCastleLife(ruins())).toBe(0);
	});

	it('stops when the season ends', () => {
		const last = settle(castle({ settledAt: at('2027-03-01T18:00:00Z') }), '2027-03-20T00:00:00Z');
		expect(last).toMatchObject({ castleMana: 100 + 2 * 30, settledAt: season.endAt });
	});
});

describe('defenders', () => {
	const guards = Array.from({ length: 40 }, (_, index) => ({ id: index, level: index % 2 ? 1 : 80 }));

	it.each([
		[1, 3],
		[3, 3],
		[4, 4],
		[5, 5],
		[6, 6]
	])('against a group of %i, the first %i of the clan come out, whatever their level', (attackers, defenders) => {
		expect(pickClanWarDefenders(guards, attackers)).toEqual(guards.slice(0, defenders));
	});

	it('are those left when there are not enough', () => {
		expect(pickClanWarDefenders(guards.slice(0, 2), 6)).toHaveLength(2);
		expect(pickClanWarDefenders([], 6)).toEqual([]);
	});
});

describe('costs', () => {
	it('asks every active player for the same, whatever the size of the clan', () => {
		const each = (players: number) => clanWarCostValue(clanCastleCost(players)) / players;
		expect(each(10)).toBeGreaterThan(700);
		expect(each(10)).toBeLessThan(900);
		expect(Math.abs(each(30) - each(10))).toBeLessThan(60);
		expect(clanCastleCost(1).every(({ quantity }) => quantity >= 1)).toBe(true);
	});

	it('charges a richer clan more for its wars, within limits', () => {
		const value = (mana: number) => clanWarCostValue(clanWarDeclarationCost(mana, 10));
		expect(value(2_000)).toBe(value(0));
		expect(Math.abs(value(0) - 5_000)).toBeLessThan(500);
		expect(Math.abs(value(8_000) - 20_000)).toBeLessThan(500);
		expect(Math.abs(value(12_000) - 30_000)).toBeLessThan(500);
		expect(value(40_000)).toBe(value(12_000));
	});

	it('asks as much for the ten hours of a rebuilding as for a new castle', () => {
		for (const players of [10, 20, 30]) {
			const castle = clanWarCostValue(clanCastleCost(players));
			expect((10 * clanWarCostValue(clanCastleHasteCost(players))) / castle, `${players}`).toBeCloseTo(1, 1);
		}
	});
});

describe('offering to the King', () => {
	const today = clanWarDay(at('2027-03-05T23:59:59Z'));

	it('is the same for everyone all day, with three different ingredients', () => {
		for (let day = today; day < today + 200; day++) {
			expect(new Set(clanWarOffering(day, 10).map(({ ingredientId }) => ingredientId)).size).toBe(3);
		}
		expect(clanWarDay(at('2027-03-05T00:00:00Z'))).toBe(today);
		expect(clanWarDay(at('2027-03-06T00:00:00Z'))).toBe(today + 1);
		expect(clanWarOffering(today, 10)).toEqual(clanWarOffering(today, 10));
	});

	it('changes from one day to the next', () => {
		const offerings = Array.from({ length: 28 }, (_, day) => JSON.stringify(clanWarOffering(today + day, 10)));
		expect(new Set(offerings).size).toBeGreaterThan(20);
	});

	it('costs about the same every day', () => {
		for (let day = today; day < today + 200; day++) {
			const value = clanWarCostValue(clanWarOffering(day, 10));
			expect(value).toBeGreaterThan(5_000);
			expect(value).toBeLessThan(7_000);
		}
	});
});

describe('loot', () => {
	it('comes out of the wall as it breaks', () => {
		const castle = { castleMana: 1_000, maxLife: 300 };
		expect(clanWarBricksMana(castle, 300)).toBe(50);
		expect(clanWarBricksMana(castle, 6)).toBeCloseTo(1);
		expect(clanWarBricksMana(castle, 0)).toBe(0);
	});

	it('is 5 % of the mana of the castle that falls, besides what came out of its wall', () => {
		expect(clanWarLoot(1_000, [{ damage: 300, mana: 50 }])).toEqual({ lost: 50, won: [100] });
	});

	it('is shared among all those that besieged it, by the damage they did', () => {
		const raids = [
			{ damage: 200, mana: 30 },
			{ damage: 100, mana: 10 },
			{ damage: 0, mana: 0 }
		];
		const { lost, won } = clanWarLoot(3_000, raids);
		expect(lost).toBe(150);
		expect(won).toEqual([130, 60, 0]);
	});
});

describe('honor', () => {
	const first = { again: false, besieged: false };

	it('is lost going for a clan below, a point for each place up to 10', () => {
		expect([2, 5, 11, 30].map(rank => clanWarHonor(1, rank, first))).toEqual([
			{ cost: 1, prize: 0 },
			{ cost: 4, prize: 0 },
			{ cost: 10, prize: 0 },
			{ cost: 10, prize: 0 }
		]);
	});

	it('is won beating a clan above, a point for each place up to 10', () => {
		expect(clanWarHonor(8, 3, first)).toEqual({ cost: 0, prize: 5 });
		expect(clanWarHonor(30, 1, first)).toEqual({ cost: 0, prize: 10 });
	});

	it('is also lost going for the same clan again, above or below', () => {
		expect(clanWarHonor(8, 3, { ...first, again: true })).toEqual({ cost: 10, prize: 5 });
		expect(clanWarHonor(3, 8, { ...first, again: true })).toEqual({ cost: 15, prize: 0 });
	});

	it('is also lost joining the siege of another clan', () => {
		expect(clanWarHonor(8, 3, { ...first, besieged: true })).toEqual({ cost: 5, prize: 5 });
		expect(clanWarHonor(3, 8, { again: true, besieged: true })).toEqual({ cost: 20, prize: 0 });
	});

	it('goes from 0 to 200', () => {
		expect(clanWarHonorAfter(100, 10)).toBe(110);
		expect(clanWarHonorAfter(195, 10)).toBe(200);
		expect(clanWarHonorAfter(5, -20)).toBe(0);
	});
});

describe('declaring a war', () => {
	const now = at('2027-03-05T00:00:00Z');
	const clan = (clanId: number, changes: Partial<ClanWarContender> = {}): ClanWarContender => ({
		clanId,
		honor: 100,
		standing: true,
		protectedUntil: null,
		declared: false,
		besiegers: 0,
		...changes
	});
	const block = (
		own: Partial<ClanWarContender>,
		rival: Partial<ClanWarContender>,
		context: Partial<Parameters<typeof clanWarDeclarationBlock>[2]> = {}
	) =>
		clanWarDeclarationBlock(clan(1, own), clan(2, rival), {
			phase: 'war',
			now,
			atWarTogether: false,
			declaredToday: 2,
			...context
		});

	it('is open for a clan already besieged, and on one that another besieges', () => {
		expect(block({}, {})).toBeNull();
		expect(block({ besiegers: 2 }, { declared: true })).toBeNull();
		expect(block({}, { besiegers: 1 })).toBeNull();
		expect(block({}, { honor: 40 })).toBeNull();
		expect(block({}, { honor: 120 })).toBeNull();
	});

	it.each([
		['phase', {}, {}, { phase: 'truce' as const }],
		['sameClan', {}, { clanId: 1 }, {}],
		['ownCastle', { standing: false }, {}, {}],
		['rivalCastle', {}, { standing: false }, {}],
		['alreadyDeclared', { declared: true }, {}, {}],
		['tooManyToday', {}, {}, { declaredToday: 3 }],
		['alreadyAtWar', {}, {}, { atWarTogether: true }],
		['rivalBusy', {}, { besiegers: 2 }, {}],
		['rivalProtected', {}, { protectedUntil: new Date(now.getTime() + 1) }, {}],
		['rivalHonor', {}, { honor: 121 }, {}]
	])('is refused: %s', (reason, own, rival, context) => {
		expect(block(own, rival, context)).toBe(reason);
	});

	it('opens again once the protection is over', () => {
		expect(block({}, { protectedUntil: now })).toBeNull();
	});
});

describe('fallen Dinoz', () => {
	it('stay out of the war, unless they were only sent away', () => {
		const back = at('2027-03-05T12:00:00Z');
		const before = new Date(back.getTime() - 1);
		expect(isClanWarDinozOut({ fallen: true, recoversAt: back }, before)).toBe(true);
		expect(isClanWarDinozOut({ fallen: true, recoversAt: back }, back)).toBe(false);
		expect(isClanWarDinozOut({ fallen: true, recoversAt: null }, back)).toBe(true);
		expect(isClanWarDinozOut({ fallen: false, recoversAt: null }, back)).toBe(false);
	});
});
