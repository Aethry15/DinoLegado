import { describe, expect, it } from 'vitest';

import { CLAN_BATTLE_DURATION_MS } from '../../src/models/clan/clanBattle.js';
import {
	CLAN_CHAMPIONSHIP_PRIZES,
	CLAN_CHAMPIONSHIP_REST_MS,
	clanChampionshipBracket,
	clanChampionshipOpponentPoints,
	clanChampionshipPlacements,
	clanChampionshipPodium,
	clanChampionshipPoints,
	clanChampionshipPrizeClans,
	clanChampionshipStage,
	drawClanChampionshipRound,
	FIRST_CLAN_CHAMPIONSHIP_CUPS,
	isClanChampionshipShown,
	nextClanChampionshipRoundStart,
	nextClanChampionshipTies,
	nextClanChampionshipWindow,
	openClanChampionshipWindow,
	rankClanChampionship
} from '../../src/models/clan/clanChampionship.js';
import { Reward, rewardList } from '../../src/models/rewards/rewardList.js';

function mulberry32(seed: number) {
	return () => {
		seed |= 0;
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const standing = (clanId: number, points: number, scoreFor = 0, scoreAgainst = 0) => ({
	clanId,
	points,
	wins: 0,
	draws: 0,
	losses: 0,
	byes: 0,
	scoreFor,
	scoreAgainst
});

describe('clan championship calendar', () => {
	it('opens registration on the 12th at midnight and starts on the 15th at 8 pm, UTC', () => {
		const window = openClanChampionshipWindow(new Date('2026-12-12T00:00:00Z'));
		expect(window?.registrationAt.toISOString()).toBe('2026-12-12T00:00:00.000Z');
		expect(window?.registrationEndAt.toISOString()).toBe('2026-12-15T00:00:00.000Z');
		expect(window?.startAt.toISOString()).toBe('2026-12-15T20:00:00.000Z');
	});

	it('has no open championship before the 12th or once it has started', () => {
		expect(openClanChampionshipWindow(new Date('2026-12-11T23:59:59Z'))).toBeNull();
		expect(openClanChampionshipWindow(new Date('2026-12-15T19:59:59Z'))).not.toBeNull();
		expect(openClanChampionshipWindow(new Date('2026-12-15T20:00:00Z'))).toBeNull();
	});

	it('is held four times a year: in March, June, September and December', () => {
		const months = Array.from({ length: 12 }, (_, month) => month + 1);
		expect(months.filter(month => openClanChampionshipWindow(new Date(Date.UTC(2027, month - 1, 13, 12))))).toEqual([
			3, 6, 9, 12
		]);
		expect(nextClanChampionshipWindow(new Date('2026-12-20T00:00:00Z')).registrationAt.toISOString()).toBe(
			'2027-03-12T00:00:00.000Z'
		);
		expect(nextClanChampionshipWindow(new Date('2026-12-01T00:00:00Z')).registrationAt.toISOString()).toBe(
			'2026-12-12T00:00:00.000Z'
		);
	});
});

describe('clan championship group phase', () => {
	it('gives 3 points for a win, 1 for a draw and none for a defeat', () => {
		expect(clanChampionshipPoints(10, 4)).toBe(3);
		expect(clanChampionshipPoints(4, 4)).toBe(1);
		expect(clanChampionshipPoints(4, 10)).toBe(0);
	});

	it('pairs every clan once and leaves one out when they are odd', () => {
		const random = mulberry32(7);
		const even = drawClanChampionshipRound([1, 2, 3, 4, 5, 6], [], [], random);
		expect(even.bye).toBeNull();
		expect(even.pairs.flat().sort()).toEqual([1, 2, 3, 4, 5, 6]);

		const odd = drawClanChampionshipRound([1, 2, 3, 4, 5], [], [], random);
		expect(odd.pairs).toHaveLength(2);
		expect([...odd.pairs.flat(), odd.bye].sort()).toEqual([1, 2, 3, 4, 5]);
	});

	it('avoids a rival already met and a second bye while it can', () => {
		const random = mulberry32(21);
		for (let i = 0; i < 30; i++) {
			const draw = drawClanChampionshipRound(
				[1, 2, 3, 4, 5],
				[
					[1, 2],
					[3, 4]
				],
				[5],
				random
			);
			expect(draw.bye).not.toBe(5);
			for (const [a, b] of draw.pairs) {
				expect([a, b].sort()).not.toEqual([1, 2]);
				expect([a, b].sort()).not.toEqual([3, 4]);
			}
		}
	});

	it('still draws a round when every pairing has been played', () => {
		const draw = drawClanChampionshipRound([1, 2], [[1, 2]], [], mulberry32(3));
		expect(draw.pairs).toHaveLength(1);
	});

	it('ranks by points, then board point difference, then board points scored', () => {
		const ranked = rankClanChampionship([
			standing(1, 6, 20, 10),
			standing(2, 9, 5, 5),
			standing(3, 6, 30, 10),
			standing(4, 6, 40, 20)
		]);
		expect(ranked.map(row => row.clanId)).toEqual([2, 4, 3, 1]);
	});

	it('puts first, among clans level on points, the one that beat stronger rivals', () => {
		// A beat clans that hardly fought (7 points between them); B beat clans that won (31).
		const ranked = rankClanChampionship([
			{ ...standing(1, 12, 80, 10), opponentPoints: 7 },
			{ ...standing(2, 12, 40, 30), opponentPoints: 31 }
		]);
		expect(ranked.map(row => row.clanId)).toEqual([2, 1]);
	});

	it('falls back to the board points when the rivals are as strong', () => {
		const ranked = rankClanChampionship([
			{ ...standing(1, 12, 40, 30), opponentPoints: 20 },
			{ ...standing(2, 12, 80, 10), opponentPoints: 20 }
		]);
		expect(ranked.map(row => row.clanId)).toEqual([2, 1]);
	});

	it('adds up the points the rivals already played have now', () => {
		const strength = clanChampionshipOpponentPoints(
			[standing(1, 12), standing(2, 9), standing(3, 3), standing(4, 0)],
			[
				{ leftClanId: 1, rightClanId: 2, played: true },
				{ leftClanId: 3, rightClanId: 4, played: true },
				{ leftClanId: 1, rightClanId: 3, played: true },
				{ leftClanId: 2, rightClanId: 4, played: false }
			]
		);
		expect(strength.get(1)).toBe(12); // 9 + 3
		expect(strength.get(2)).toBe(12); // only the played battle against 1
		expect(strength.get(3)).toBe(12); // 0 + 12
		expect(strength.get(4)).toBe(3);
	});

	it('counts a round without a rival as the average of the real rivals', () => {
		const strength = clanChampionshipOpponentPoints(
			[standing(1, 9), standing(2, 6), standing(3, 10), standing(4, 0)],
			[
				{ leftClanId: 1, rightClanId: 2, played: true },
				{ leftClanId: 1, rightClanId: 3, played: true },
				{ leftClanId: 1, rightClanId: null, played: false },
				{ leftClanId: 4, rightClanId: null, played: false }
			]
		);
		expect(strength.get(1)).toBe(24); // 6 + 10, plus their average 8
		expect(strength.get(4)).toBe(0); // no real rival yet
	});
});

describe('clan championship finals', () => {
	it('sets the first against the last among the best eight', () => {
		expect(clanChampionshipBracket([11, 12, 13, 14, 15, 16, 17, 18, 19, 20])).toEqual([
			[11, 18],
			[14, 15],
			[12, 17],
			[13, 16]
		]);
	});

	it('lets the best clans pass when fewer than eight take part', () => {
		expect(clanChampionshipBracket([1, 2, 3, 4, 5])).toEqual([
			[1, null],
			[4, 5],
			[2, null],
			[3, null]
		]);
		expect(clanChampionshipBracket([1, 2, 3, 4])).toEqual([
			[1, 4],
			[2, 3]
		]);
		expect(clanChampionshipBracket([1, 2, 3])).toEqual([
			[1, null],
			[2, 3]
		]);
		expect(clanChampionshipBracket([1, 2])).toEqual([[1, 2]]);
		expect(clanChampionshipBracket([1])).toEqual([]);
	});

	it('pairs the winners of neighbouring ties and names the rounds', () => {
		expect(nextClanChampionshipTies([1, 5, 2, 3])).toEqual([
			[1, 5],
			[2, 3]
		]);
		expect(clanChampionshipStage(4)).toBe('quarter');
		expect(clanChampionshipStage(2)).toBe('semi');
		expect(clanChampionshipStage(1)).toBe('final');
	});
});

describe('nextClanChampionshipRoundStart', () => {
	const day = 24 * 60 * 60 * 1000;
	it('starts every round at the same hour, two days after the one before', () => {
		const starts = [new Date('2027-03-15T20:00:00.000Z')];
		for (let round = 1; round < 7; round++) {
			const end = new Date(starts[round - 1]!.getTime() + CLAN_BATTLE_DURATION_MS);
			starts.push(nextClanChampionshipRoundStart(end, new Date(end.getTime() + 5 * 60 * 1000)));
		}
		expect(starts.map(start => start.toISOString())).toEqual(
			[15, 17, 19, 21, 23, 25, 27].map(date => `2027-03-${date}T20:00:00.000Z`)
		);
	});

	it('leaves six hours to each battle', () => {
		expect(CLAN_BATTLE_DURATION_MS).toBe(6 * 60 * 60 * 1000);
	});

	it('never starts in the past when the round was closed late', () => {
		const end = new Date('2027-02-17T01:00:00.000Z');
		const now = new Date(end.getTime() + 3 * day);
		expect(nextClanChampionshipRoundStart(end, now)).toEqual(now);
	});

	it('counts the rest from now when the round had no battle', () => {
		const now = new Date('2027-02-17T01:00:00.000Z');
		expect(nextClanChampionshipRoundStart(null, now).getTime()).toBe(now.getTime() + CLAN_CHAMPIONSHIP_REST_MS);
	});
});
describe('clanChampionshipPlacements', () => {
	const tie = (round: number, left: number | null, right: number | null, winner: number | null) => ({
		round,
		leftClanId: left,
		rightClanId: right,
		winnerClanId: winner
	});
	// Ten clans: 1 to 8 reach the final phases, 9 and 10 stay in the groups.
	const clans = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
	const groups = [tie(1, 1, 9, 1), tie(2, 10, 2, 10), tie(3, 3, 4, null), tie(4, 9, 10, 9)];

	it('places every clan by the round where it fell', () => {
		const finals = [
			tie(5, 1, 8, 1),
			tie(5, 4, 5, 5),
			tie(5, 2, 7, 7),
			tie(5, 3, 6, 3),
			tie(6, 1, 5, 1),
			tie(6, 7, 3, 3),
			tie(7, 1, 3, 3)
		];
		const placements = clanChampionshipPlacements(clans, [...groups, ...finals]);
		expect(placements.get(3)).toBe('champion');
		expect(placements.get(1)).toBe('runnerUp');
		expect(placements.get(5)).toBe('semi');
		expect(placements.get(7)).toBe('semi');
		for (const clanId of [2, 4, 6, 8]) expect(placements.get(clanId)).toBe('finals');
		expect(placements.get(9)).toBe('groups');
		expect(placements.get(10)).toBe('groups');
		const podiumOrder = [3, 1, 5, 7, 2, 4, 6, 8, 9, 10];
		const prizes = podiumOrder.map(id => CLAN_CHAMPIONSHIP_PRIZES[placements.get(id)!]);
		expect(prizes.map(prize => prize.gold)).toEqual([
			600_000, 500_000, 400_000, 400_000, 300_000, 300_000, 300_000, 300_000, 200_000, 200_000
		]);
		expect(prizes.map(prize => prize.goldenNapodinos)).toEqual([2, 2, 1, 1, 1, 1, 1, 1, 0, 0]);
		expect(prizes.map(prize => prize.treasureTickets)).toEqual([300, 250, 200, 200, 150, 150, 150, 150, 100, 100]);
	});

	it('counts a free pass of the final phases as reaching them', () => {
		// Three finalists: clan 1 goes straight to the final.
		const finals = [tie(5, 1, null, 1), tie(5, 2, 3, 2), tie(6, 1, 2, 2)];
		const placements = clanChampionshipPlacements([1, 2, 3, 4], [...finals]);
		expect(placements.get(2)).toBe('champion');
		expect(placements.get(1)).toBe('runnerUp');
		expect(placements.get(3)).toBe('semi');
		expect(placements.get(4)).toBe('groups');
	});
});

describe('clanChampionshipPrizeClans', () => {
	const start = new Date('2026-12-16T01:00:00Z');
	const at = (hours: number) => new Date(start.getTime() + hours * 3600_000);
	const join = (userId: string, clanId: number, hours: number) => ({ userId, clanId, joined: true, at: at(hours) });
	const leave = (userId: string, clanId: number, hours: number) => ({ userId, clanId, joined: false, at: at(hours) });

	it('pays the clan a player belonged to when the championship began, even after leaving it', () => {
		const prize = clanChampionshipPrizeClans([1, 2], start, [join('ana', 1, -100), leave('ana', 1, 30)], []);
		expect(prize.get('ana')).toBe(1);
	});

	it('pays the last registered clan a player joined during the groups', () => {
		const events = [join('ana', 1, -100), leave('ana', 1, 30), join('ana', 2, 40)];
		expect(clanChampionshipPrizeClans([1, 2], start, events, []).get('ana')).toBe(2);
	});

	it('keeps the registered clan when the player then joins a clan outside the championship', () => {
		const events = [join('ana', 1, -100), leave('ana', 1, 30), join('ana', 9, 40)];
		expect(clanChampionshipPrizeClans([1, 2], start, events, []).get('ana')).toBe(1);
	});

	it('pays nothing to a player who left before the championship began', () => {
		const events = [join('ana', 1, -100), leave('ana', 1, -10)];
		expect(clanChampionshipPrizeClans([1, 2], start, events, []).has('ana')).toBe(false);
	});

	it('pays a player with no clan who joins a registered clan during the groups', () => {
		expect(clanChampionshipPrizeClans([1, 2], start, [join('ana', 2, 20)], []).get('ana')).toBe(2);
	});

	it('falls back on the current members the history misses', () => {
		const prize = clanChampionshipPrizeClans(
			[1],
			start,
			[],
			[
				{ userId: 'leo', clanId: 1 },
				{ userId: 'max', clanId: 7 }
			]
		);
		expect(prize.get('leo')).toBe(1);
		expect(prize.has('max')).toBe(false);
	});
});

describe('championship podium and visibility', () => {
	it('names the champion, the runner-up and the semifinalists', () => {
		const placements = new Map([
			[1, 'champion' as const],
			[2, 'runnerUp' as const],
			[3, 'semi' as const],
			[4, 'semi' as const],
			[5, 'finals' as const]
		]);
		expect(clanChampionshipPodium(placements)).toEqual({ champion: 1, runnerUp: 2, semifinalists: [3, 4] });
	});

	it('shows the championship until 72 hours after the final', () => {
		const end = new Date('2026-12-30T00:00:00Z');
		expect(isClanChampionshipShown(null, end)).toBe(true);
		expect(isClanChampionshipShown(end, new Date('2027-01-01T23:59:00Z'))).toBe(true);
		expect(isClanChampionshipShown(end, new Date('2027-01-02T00:00:00Z'))).toBe(false);
	});
});

describe('cups of the 1st Clan Championship', () => {
	it('gives all participants one box and only the top four clans their respective extra awards', () => {
		expect(FIRST_CLAN_CHAMPIONSHIP_CUPS).toEqual({
			champion: [Reward.CH1X3A, Reward.CH1X1A],
			runnerUp: [Reward.CH1X3A, Reward.CH1X1B],
			semi: [Reward.CH1X3A, Reward.CH1X2B],
			finals: [Reward.CH1X3A],
			groups: [Reward.CH1X3A]
		});
	});

	it('shows every cup among the epic rewards, under the name of its picture', () => {
		for (const cup of Object.values(FIRST_CLAN_CHAMPIONSHIP_CUPS).flat()) {
			expect(rewardList[cup].displayed).toBe(true);
		}
		expect(rewardList[Reward.CH1X3A].name).toBe('ch1x3a');
	});
});
