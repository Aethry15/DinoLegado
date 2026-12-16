import {
	CLAN_BATTLE_DOOMSDAY_THEME,
	type ClanBattleObstacle,
	generateClanBattleBoard,
	isClanBattleBoardSymmetric
} from '@dinorpg/core/models/clan/clanBattle.js';
import { describe, expect, it, vi } from 'vitest';

import { redrawUnstartedBoards } from '../../src/Clan/Service/clanChampionship.service.js';

vi.mock('../../src/prisma.js', () => ({ prisma: {} }));

const now = new Date('2026-12-16T12:00:00Z');
const tomorrow = new Date('2026-12-17T12:00:00Z');
const yesterday = new Date('2026-12-15T12:00:00Z');
/** A board drawn before the mirrored halves: one obstacle with no twin. */
const oldBoard: ClanBattleObstacle[] = [{ x: 4, y: 2, stump: false }];

function fakeDb(dinozCount = 0) {
	const update = vi.fn();
	return {
		update,
		db: {
			clanBattle: { update },
			clanBattleDinoz: { count: vi.fn().mockResolvedValue(dinozCount) }
		} as never
	};
}

const battle = (over: Partial<{ theme: string; obstacles: unknown; startAt: Date; finishedAt: Date | null }> = {}) => ({
	id: 7,
	theme: 'mushroom',
	obstacles: oldBoard as never,
	startAt: tomorrow,
	finishedAt: null,
	...over
});

describe('boards of championship battles that have not started', () => {
	it('redraws an old board with the mirrored halves and the look its round must have', async () => {
		const { db, update } = fakeDb();
		await redrawUnstartedBoards(db, [{ battle: battle(), theme: CLAN_BATTLE_DOOMSDAY_THEME }], now);
		expect(update).toHaveBeenCalledTimes(1);
		const { data } = update.mock.calls[0]![0] as { data: { theme: string; obstacles: ClanBattleObstacle[] } };
		expect(data.theme).toBe(CLAN_BATTLE_DOOMSDAY_THEME);
		expect(isClanBattleBoardSymmetric(data.obstacles)).toBe(true);
	});

	it('keeps the battle’s own look when its round asks for none, and changes a wrong one', async () => {
		const { db, update } = fakeDb();
		await redrawUnstartedBoards(db, [{ battle: battle({ theme: 'cactus' }) }], now);
		expect((update.mock.calls[0]![0] as { data: { theme: string } }).data.theme).toBe('cactus');
		// Already mirrored, but not the look its round must have.
		const mirrored = generateClanBattleBoard(Math.random, 'mushroom');
		const wrong = fakeDb();
		await redrawUnstartedBoards(
			wrong.db,
			[{ battle: battle({ theme: 'mushroom', obstacles: mirrored.obstacles }), theme: CLAN_BATTLE_DOOMSDAY_THEME }],
			now
		);
		expect((wrong.update.mock.calls[0]![0] as { data: { theme: string } }).data.theme).toBe(CLAN_BATTLE_DOOMSDAY_THEME);
	});

	it('leaves alone a board that already follows the rules, a started battle and one with Dinoz in it', async () => {
		const current = generateClanBattleBoard(Math.random, CLAN_BATTLE_DOOMSDAY_THEME);
		const done = fakeDb();
		await redrawUnstartedBoards(
			done.db,
			[
				battle({ theme: current.theme, obstacles: current.obstacles }),
				battle({ startAt: yesterday }),
				battle({ finishedAt: yesterday })
			].map(b => ({ battle: b, theme: CLAN_BATTLE_DOOMSDAY_THEME })),
			now
		);
		expect(done.update).not.toHaveBeenCalled();
		const entered = fakeDb(1);
		await redrawUnstartedBoards(entered.db, [{ battle: battle(), theme: CLAN_BATTLE_DOOMSDAY_THEME }], now);
		expect(entered.update).not.toHaveBeenCalled();
	});
});
