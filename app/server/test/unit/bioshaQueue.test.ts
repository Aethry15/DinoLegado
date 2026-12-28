import type { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createTurns } from '../../src/Biosha/Service/bioshaQueue.js';

beforeEach(() => void vi.useFakeTimers({ now: 0 }));
afterEach(() => void vi.useRealTimers());

describe('the queue of the attacks on Biosha', () => {
	it('sends the attacks that arrive together one by one, a second apart and in order', async () => {
		const inTurn = createTurns(1000, 30);
		const started: [string, number][] = [];
		const attacks = ['a', 'b', 'c', 'd'].map(user =>
			inTurn(user, async () => {
				started.push([user, performance.now()]);
				return user;
			})
		);
		await vi.advanceTimersByTimeAsync(3000);
		expect(await Promise.all(attacks)).toEqual(['a', 'b', 'c', 'd']);
		expect(started).toEqual([
			['a', 0],
			['b', 1000],
			['c', 2000],
			['d', 3000]
		]);
		// Whoever comes later finds nobody and does not wait.
		await vi.advanceTimersByTimeAsync(5000);
		expect(await inTurn('a', async () => performance.now())).toBe(8000);
	});

	it('never runs two at once, even if one takes more than a second', async () => {
		const inTurn = createTurns(1000, 30);
		let running = 0;
		let most = 0;
		const slow = async () => {
			most = Math.max(most, ++running);
			await new Promise(resolve => setTimeout(resolve, 2500));
			running--;
			return performance.now();
		};
		const attacks = [inTurn('a', slow), inTurn('b', slow)];
		await vi.advanceTimersByTimeAsync(5000);
		expect(await Promise.all(attacks)).toEqual([2500, 5000]);
		expect(most).toBe(1);
	});

	it('goes on at once after an attack that was refused', async () => {
		const inTurn = createTurns(1000, 30);
		const refused = expect(inTurn('a', () => Promise.reject(new Error('dead')))).rejects.toThrow('dead');
		const next = inTurn('b', async () => performance.now());
		await vi.advanceTimersByTimeAsync(0);
		await refused;
		expect(await next).toBe(0);
	});

	it('takes one attack of each player, and no more than fit', async () => {
		const inTurn = createTurns(1000, 2);
		const attack = async () => 'done';
		const code = (turn: Promise<string>) =>
			turn.catch((error: ExpectedError) => `${error.statusCode} ${error.message}`);
		const answers = Promise.all(['a', 'a', 'b', 'c'].map(user => code(inTurn(user, attack))));
		await vi.advanceTimersByTimeAsync(1000);
		expect(await answers).toEqual(['done', '409 biosha.alreadyAttacking', 'done', '503 biosha.queueFull']);
		const again = inTurn('c', attack);
		await vi.advanceTimersByTimeAsync(1000);
		expect(await again).toBe('done');
	});
});
