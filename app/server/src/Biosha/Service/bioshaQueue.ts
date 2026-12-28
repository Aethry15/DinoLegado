import { BIOSHA_ATTACK_GAP_MS, BIOSHA_QUEUE_SIZE } from '@dinorpg/core/models/biosha/bioshaEvent.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';

/**
 * Attacks that arrive together wait here for their turn, in order: one at a time, each one starting at least
 * `gapMs` after the one before. They wait before opening a transaction, so a crowd keeps no connection of the
 * database busy. A player waits with one attack only, and the queue never grows over `size`.
 */
export function createTurns(gapMs: number, size: number) {
	const waiting = new Set<string>();
	let last: Promise<unknown> = Promise.resolve();
	let startedAt = -Infinity;

	return async function inTurn<T>(userId: string, attack: () => Promise<T>): Promise<T> {
		if (waiting.has(userId)) throw new ExpectedError('biosha.alreadyAttacking', { statusCode: 409 });
		if (waiting.size >= size) throw new ExpectedError('biosha.queueFull', { statusCode: 503 });
		waiting.add(userId);
		const turn = last.then(async () => {
			const wait = startedAt + gapMs - performance.now();
			if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
			const before = startedAt;
			startedAt = performance.now();
			try {
				return await attack();
			} catch (error) {
				// Nobody fought: the next one has nothing to wait for.
				startedAt = before;
				throw error;
			}
		});
		last = turn.catch(() => undefined);
		try {
			return await turn;
		} finally {
			waiting.delete(userId);
		}
	};
}

/** The only queue of the server. */
export const bioshaTurns = createTurns(BIOSHA_ATTACK_GAP_MS, BIOSHA_QUEUE_SIZE);
