import { AsyncLocalStorage } from 'node:async_hooks';

import { GAMEPLAY_LOCK_SLOTS, OTHER_TRANSACTION_SLOTS } from '../../config/database.js';

/** Runs at most `size` jobs at once; the others wait in memory, without holding a database connection. */
export function createSlots(size: number) {
	const queue: Array<() => void> = [];
	let free = size;
	return async <T>(job: () => Promise<T>): Promise<T> => {
		if (free > 0) free--;
		else await new Promise<void>(resolve => queue.push(resolve));
		try {
			return await job();
		} finally {
			const next = queue.shift();
			if (next) next();
			else free++;
		}
	};
}

const holdsSlot = new AsyncLocalStorage<true>();
const gameplaySlots = createSlots(GAMEPLAY_LOCK_SLOTS);
const transactionSlots = createSlots(OTHER_TRANSACTION_SLOTS);
const accountQueues = new Map<string, Promise<void>>();
const waitingTurns = new Map<string, number>();

/** Actions of an account still waiting here for their turn, before they reach the database lock. */
export function countWaitingTurns(userId: string): number {
	return waitingTurns.get(userId) ?? 0;
}

/** Wait for a turn to open a transaction. One opened from inside another action already has its turn. */
export function withTransactionSlot<T>(job: () => Promise<T>): Promise<T> {
	if (holdsSlot.getStore()) return job();
	return transactionSlots(() => holdsSlot.run(true, job));
}

/** Wait for a turn to take an account lock: the actions of one account go one by one, in order. */
export async function withGameplaySlot<T>(userId: string, job: () => Promise<T>): Promise<T> {
	if (holdsSlot.getStore()) return job();

	const previous = accountQueues.get(userId);
	let finish!: () => void;
	const turn = new Promise<void>(resolve => (finish = resolve));
	accountQueues.set(userId, turn);
	waitingTurns.set(userId, countWaitingTurns(userId) + 1);
	await previous;
	try {
		return await gameplaySlots(() => {
			const waiting = countWaitingTurns(userId) - 1;
			if (waiting > 0) waitingTurns.set(userId, waiting);
			else waitingTurns.delete(userId);
			return holdsSlot.run(true, job);
		});
	} finally {
		if (accountQueues.get(userId) === turn) accountQueues.delete(userId);
		finish();
	}
}
