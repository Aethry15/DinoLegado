import { describe, it, expect, vi } from 'vitest';
import { availableDinozIds } from '../../src/Dojo/Controller/dojoFight.controller.js';
import { getChallengeTeam, pickOpponentIds } from '../../src/Dojo/Controller/dojoChallenge.controller.js';

const { findMany, findUnique } = vi.hoisted(() => ({ findMany: vi.fn(), findUnique: vi.fn() }));
vi.mock('../../src/prisma.js', () => ({ prisma: { dinoz: { findMany }, dojo: { findUnique } } }));

describe('Dojo rosters', () => {
	it('only offers active Dinoz for training on either side', () => {
		expect(
			availableDinozIds([
				{ id: 1, state: null },
				{ id: 2, state: 'resting' },
				{ id: 3, state: 'clinic' },
				{ id: 4, state: 'frozen' },
				{ id: 5, state: 'sacrificed' },
				{ id: 6, state: 'selling' },
				{ id: 7, state: 'unfreezing' }
			])
		).toEqual([1, 2, 3]);
	});
	it('keeps frozen opponents and excludes sacrifices across all three search ranges', async () => {
		findMany
			.mockResolvedValueOnce([])
			.mockResolvedValueOnce([])
			.mockResolvedValueOnce([{ id: 4 }]);
		expect(await pickOpponentIds([{ id: 1, level: 20 }], 'owner')).toEqual([4]);
		expect(findMany).toHaveBeenCalledTimes(3);
		for (const [query] of findMany.mock.calls) {
			expect(query.where.OR).toEqual([{ state: null }, { state: { not: 'sacrificed' } }]);
		}
	});
	it('rechecks the two saved rosters separately', async () => {
		await getChallengeTeam('owner');
		const { team, DojoOpponents } = findUnique.mock.calls[0][0].select;
		expect(team.where.dinoz.OR[1].state.notIn).toEqual(expect.arrayContaining(['frozen', 'sacrificed']));
		expect(DojoOpponents.where.dinoz.OR).toEqual([{ state: null }, { state: { not: 'sacrificed' } }]);
	});
});
